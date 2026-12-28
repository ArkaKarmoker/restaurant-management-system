import hashlib

from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, FloatField, Q, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotAuthenticated, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import IsAdminOrReadOnly, IsAdminRole
from config.cache_utils import (
    bump_menu_cache,
    get_menu_cache_version,
    safe_cache_get,
    safe_cache_set,
)
from config.demo_mode import (
    CORE_DEMO_ADDON_NAMES,
    CORE_DEMO_CATEGORY_NAMES,
    CORE_DEMO_FOOD_NAMES,
    is_demo_mode,
    raise_demo_blocked,
)

from .filters import FoodItemFilter
from .models import Category, FoodAddOn, FoodItem, FoodReview
from .serializers import (
    AdminFoodReviewModerationSerializer,
    BulkDeleteSerializer,
    BulkFoodAvailabilitySerializer,
    CategorySerializer,
    FoodAddOnSerializer,
    FoodItemSerializer,
    FoodReviewSerializer,
    FoodReviewWriteSerializer,
)
from .tree import get_category_tree_dfs


def user_has_verified_purchase(user, food_item: FoodItem) -> bool:
    """Return True if the user has a completed or paid non-cancelled order containing this dish."""
    if not user or not user.is_authenticated:
        return False
    from orders.models import Order, OrderItem

    return (
        OrderItem.objects.filter(order__customer=user, food_item=food_item)
        .filter(
            Q(order__status=Order.OrderStatus.COMPLETED)
            | (
                ~Q(order__status=Order.OrderStatus.CANCELLED)
                & Q(order__payment__payment_status="Paid")
            )
        )
        .exists()
    )


class CategoryViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminOrReadOnly]
    serializer_class = CategorySerializer
    filterset_fields = ["parent"]
    search_fields = ["name", "description"]
    ordering_fields = ["name", "created_at"]

    def get_queryset(self):
        return (
            Category.objects.select_related("parent")
            .annotate(
                subcategories_count=Count("subcategories", distinct=True),
                food_count=Count("foods", distinct=True),
                available_food_count=Count(
                    "foods",
                    filter=Q(foods__is_available=True)
                    & (Q(foods__stock_quantity__isnull=True) | Q(foods__stock_quantity__gt=0)),
                    distinct=True,
                ),
            )
            .order_by("name")
        )

    def list(self, request, *args, **kwargs):
        ver = get_menu_cache_version()
        qhash = hashlib.md5(request.get_full_path().encode("utf-8")).hexdigest()[:12]
        cache_key = f"rms:menu:categories_list:v{ver}:{qhash}"
        cached = safe_cache_get(cache_key)
        if cached is not None:
            return Response(cached)
        response = super().list(request, *args, **kwargs)
        safe_cache_set(cache_key, response.data, timeout=900)
        return response

    @action(detail=False, methods=["get"], url_path="tree")
    def tree(self, _request):
        """Return recursive category hierarchy constructed via DFS and cached in Redis."""
        return Response(get_category_tree_dfs())

    def perform_update(self, serializer):
        instance = self.get_object()
        if is_demo_mode() and instance.name in CORE_DEMO_CATEGORY_NAMES:
            new_name = serializer.validated_data.get("name", instance.name)
            if new_name != instance.name:
                raise_demo_blocked(
                    f"Renaming core showcase category '{instance.name}' is disabled"
                )
        serializer.save()

    def perform_destroy(self, instance):
        if is_demo_mode() and instance.name in CORE_DEMO_CATEGORY_NAMES:
            raise_demo_blocked(
                f"Deleting core showcase category '{instance.name}' is disabled. Create a new category to test deletion"
            )
        instance.delete()


class FoodItemViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminOrReadOnly]
    serializer_class = FoodItemSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filterset_class = FoodItemFilter
    search_fields = ["name", "description", "category__name"]
    ordering_fields = [
        "name",
        "price",
        "preparation_time",
        "created_at",
        "average_rating",
        "review_count",
    ]

    def get_queryset(self):
        qs = (
            FoodItem.objects.select_related("category", "category__parent")
            .prefetch_related("addons", "variations")
            .annotate(
                review_count=Count(
                    "reviews",
                    filter=Q(reviews__is_approved=True),
                    distinct=True,
                ),
                average_rating=Coalesce(
                    Avg("reviews__rating", filter=Q(reviews__is_approved=True)),
                    Value(0.0),
                    output_field=FloatField(),
                ),
            )
            .order_by("-is_featured", "name")
        )
        user = self.request.user
        is_privileged = bool(
            user
            and user.is_authenticated
            and (user.is_admin_role or user.is_staff_role)
        )
        if not is_privileged:
            qs = qs.filter(is_available=True)
        return qs

    def perform_destroy(self, instance):
        if is_demo_mode() and instance.name in CORE_DEMO_ADDON_NAMES:
            raise_demo_blocked(
                f"Deleting core add-on '{instance.name}' is disabled. Create a new add-on to test deletion"
            )
        instance.delete()

    def list(self, request, *args, **kwargs):
        user = request.user
        is_privileged = bool(
            user and user.is_authenticated and (user.is_admin_role or user.is_staff_role)
        )
        role_scope = "priv" if is_privileged else "pub"
        ver = get_menu_cache_version()
        qhash = hashlib.md5(request.get_full_path().encode("utf-8")).hexdigest()[:12]
        cache_key = f"rms:menu:foods_list:v{ver}:{role_scope}:{qhash}"
        cached = safe_cache_get(cache_key)
        if cached is not None:
            return Response(cached)
        response = super().list(request, *args, **kwargs)
        safe_cache_set(cache_key, response.data, timeout=300)
        return response

    def perform_update(self, serializer):
        instance = self.get_object()
        if is_demo_mode() and instance.name in CORE_DEMO_FOOD_NAMES:
            new_name = serializer.validated_data.get("name", instance.name)
            if new_name != instance.name:
                raise_demo_blocked(
                    f"Renaming core showcase dish '{instance.name}' is disabled. You can still edit pricing, discounts, or create a new test dish"
                )
        serializer.save()

    def perform_destroy(self, instance):
        if is_demo_mode() and instance.name in CORE_DEMO_FOOD_NAMES:
            raise_demo_blocked(
                f"Deleting core showcase dish '{instance.name}' is disabled. Create a new test dish to test deletion"
            )
        instance.delete()

    @action(
        detail=False,
        methods=["post"],
        url_path="bulk-delete",
        permission_classes=[IsAdminRole],
    )
    def bulk_delete(self, request):
        """Atomically delete many menu items in one request (all-or-nothing)."""
        if is_demo_mode():
            raise_demo_blocked("Bulk deleting menu items is disabled")
        serializer = BulkDeleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ids = serializer.validated_data["ids"]

        with transaction.atomic():
            foods = FoodItem.objects.filter(id__in=ids)
            found_ids = sorted(foods.values_list("id", flat=True))
            foods.delete()

        return Response(
            {
                "deleted": len(found_ids),
                "deleted_ids": found_ids,
                "not_found_ids": sorted(set(ids) - set(found_ids)),
            },
            status=status.HTTP_200_OK,
        )

    @action(
        detail=False,
        methods=["post"],
        url_path="bulk-availability",
        permission_classes=[IsAdminRole],
    )
    def bulk_availability(self, request):
        """Atomically enable or disable availability for many menu items in one request."""
        serializer = BulkFoodAvailabilitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ids = serializer.validated_data["ids"]
        is_available = serializer.validated_data["is_available"]

        if is_demo_mode() and not is_available:
            raise_demo_blocked("Bulk disabling menu availability is disabled")

        with transaction.atomic():
            foods = FoodItem.objects.filter(id__in=ids)
            found_ids = sorted(foods.values_list("id", flat=True))
            foods.update(is_available=is_available, updated_at=timezone.now())
        bump_menu_cache()

        return Response(
            {
                "updated": len(found_ids),
                "updated_ids": found_ids,
                "not_found_ids": sorted(set(ids) - set(found_ids)),
                "is_available": is_available,
            },
            status=status.HTTP_200_OK,
        )

    @action(
        detail=True,
        methods=["patch"],
        url_path="availability",
        permission_classes=[IsAdminRole],
    )
    def availability(self, request, pk=None):
        food = self.get_object()
        if "is_available" in request.data:
            raw_val = request.data["is_available"]
            if isinstance(raw_val, str):
                food.is_available = raw_val.lower() in ("true", "1", "yes")
            else:
                food.is_available = bool(raw_val)
        else:
            food.is_available = not food.is_available
        food.save(update_fields=["is_available", "updated_at"])
        serializer = self.get_serializer(food)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(
        detail=True,
        methods=["get", "post"],
        url_path="reviews",
        permission_classes=[AllowAny],
        serializer_class=FoodReviewWriteSerializer,
    )
    def reviews(self, request, pk=None):
        """List approved reviews + rating summary for a dish, or submit a new customer review."""
        food = self.get_object()

        if request.method == "POST":
            if not request.user or not request.user.is_authenticated:
                raise NotAuthenticated("Authentication credentials were not provided.")
            if FoodReview.objects.filter(food_item=food, user=request.user).exists():
                raise ValidationError(
                    {
                        "detail": "You have already reviewed this dish. Please edit your existing review instead."
                    }
                )
            serializer = FoodReviewWriteSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            verified = user_has_verified_purchase(request.user, food)
            try:
                review = FoodReview.objects.create(
                    food_item=food,
                    user=request.user,
                    is_verified_purchase=verified,
                    is_approved=True,
                    **serializer.validated_data,
                )
            except IntegrityError as exc:
                raise ValidationError(
                    {"detail": "You have already reviewed this dish."}
                ) from exc
            review = (
                FoodReview.objects.select_related("food_item", "user")
                .annotate(helpful_count=Count("helpful_voters", distinct=True))
                .get(pk=review.pk)
            )
            return Response(
                FoodReviewSerializer(
                    review,
                    context={"request": request, "helpful_review_ids": set()},
                ).data,
                status=status.HTTP_201_CREATED,
            )

        # GET: Rating summary + filtered/sorted approved reviews
        approved_qs = (
            FoodReview.objects.filter(food_item=food, is_approved=True)
            .select_related("food_item", "user")
            .annotate(helpful_count=Count("helpful_voters", distinct=True))
        )

        # Compute full breakdown across all approved reviews of this dish (clean base queryset)
        breakdown = {"5": 0, "4": 0, "3": 0, "2": 0, "1": 0}
        total_count = 0
        rating_sum = 0
        for row in (
            FoodReview.objects.filter(food_item=food, is_approved=True)
            .values("rating")
            .annotate(cnt=Count("id"))
        ):
            key = str(row["rating"])
            cnt = int(row["cnt"])
            if key in breakdown:
                breakdown[key] = cnt
            total_count += cnt
            rating_sum += int(row["rating"]) * cnt
        avg_rating = round(rating_sum / total_count, 1) if total_count > 0 else None

        # Optional filters for the review list
        filtered_qs = approved_qs
        rating_param = request.query_params.get("rating")
        if rating_param and rating_param.isdigit() and 1 <= int(rating_param) <= 5:
            filtered_qs = filtered_qs.filter(rating=int(rating_param))
        verified_param = request.query_params.get("verified")
        if verified_param and verified_param.lower() in ("true", "1", "yes"):
            filtered_qs = filtered_qs.filter(is_verified_purchase=True)

        sort_param = (request.query_params.get("sort") or "newest").lower()
        if sort_param == "highest":
            filtered_qs = filtered_qs.order_by("-rating", "-created_at")
        elif sort_param == "lowest":
            filtered_qs = filtered_qs.order_by("rating", "-created_at")
        elif sort_param == "helpful":
            filtered_qs = filtered_qs.order_by("-helpful_count", "-created_at")
        else:
            filtered_qs = filtered_qs.order_by("-created_at")

        helpful_ids: set[int] = set()
        my_review_data = None
        has_verified = False
        if request.user and request.user.is_authenticated:
            helpful_ids = set(
                request.user.helpful_reviews.filter(food_item=food).values_list("id", flat=True)
            )
            has_verified = user_has_verified_purchase(request.user, food)
            my_obj = (
                FoodReview.objects.filter(food_item=food, user=request.user)
                .select_related("food_item", "user")
                .annotate(helpful_count=Count("helpful_voters", distinct=True))
                .first()
            )
            if my_obj is not None:
                my_review_data = FoodReviewSerializer(
                    my_obj,
                    context={"request": request, "helpful_review_ids": helpful_ids},
                ).data

        reviews_data = FoodReviewSerializer(
            filtered_qs,
            many=True,
            context={"request": request, "helpful_review_ids": helpful_ids},
        ).data

        return Response(
            {
                "food_id": food.id,
                "average_rating": avg_rating,
                "review_count": total_count,
                "rating_breakdown": breakdown,
                "my_review": my_review_data,
                "can_review": bool(
                    request.user and request.user.is_authenticated and my_review_data is None
                ),
                "has_verified_purchase": has_verified,
                "reviews": reviews_data,
            },
            status=status.HTTP_200_OK,
        )


class FoodReviewViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """Manage dish reviews: owners can edit/delete theirs; admins can moderate, reply, and delete."""

    permission_classes = [AllowAny]
    serializer_class = FoodReviewSerializer
    search_fields = ["food_item__name", "user__username", "user__first_name", "user__last_name", "title", "comment"]
    ordering_fields = ["created_at", "rating", "helpful_count"]

    def get_queryset(self):
        qs = (
            FoodReview.objects.select_related("food_item", "user")
            .annotate(helpful_count=Count("helpful_voters", distinct=True))
            .order_by("-created_at")
        )
        user = self.request.user
        is_admin = bool(user and user.is_authenticated and user.is_admin_role)
        if not is_admin:
            if user and user.is_authenticated:
                qs = qs.filter(Q(is_approved=True) | Q(user=user))
            else:
                qs = qs.filter(is_approved=True)

        params = self.request.query_params
        food_id = params.get("food_item")
        if food_id and food_id.isdigit():
            qs = qs.filter(food_item_id=int(food_id))
        rating_val = params.get("rating")
        if rating_val and rating_val.isdigit() and 1 <= int(rating_val) <= 5:
            qs = qs.filter(rating=int(rating_val))
        approved_val = params.get("is_approved")
        if is_admin and approved_val is not None and approved_val != "":
            qs = qs.filter(is_approved=approved_val.lower() in ("true", "1", "yes"))
        verified_val = params.get("verified")
        if verified_val is not None and verified_val != "":
            qs = qs.filter(is_verified_purchase=verified_val.lower() in ("true", "1", "yes"))
        replied_val = params.get("replied")
        if replied_val is not None and replied_val != "":
            if replied_val.lower() in ("true", "1", "yes"):
                qs = qs.exclude(admin_reply="")
            else:
                qs = qs.filter(admin_reply="")
        return qs

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        user = self.request.user
        if user and user.is_authenticated:
            ctx["helpful_review_ids"] = set(
                user.helpful_reviews.values_list("id", flat=True)
            )
        else:
            ctx["helpful_review_ids"] = set()
        return ctx

    def update(self, request, *args, **kwargs):
        if not request.user or not request.user.is_authenticated:
            raise NotAuthenticated("Authentication credentials were not provided.")
        instance = self.get_object()
        is_admin = request.user.is_admin_role
        is_owner = instance.user_id == request.user.id
        if not is_admin and not is_owner:
            raise PermissionDenied("You do not have permission to edit this review.")

        partial = kwargs.pop("partial", True)
        if is_admin:
            write_ser = AdminFoodReviewModerationSerializer(
                instance, data=request.data, partial=partial
            )
            write_ser.is_valid(raise_exception=True)
            data = dict(write_ser.validated_data)
            if not is_owner:
                # Admins moderate visibility & reply without altering customer's rating/comment
                for field in ("rating", "title", "comment"):
                    data.pop(field, None)
            if "admin_reply" in data:
                reply_text = data["admin_reply"].strip()
                data["admin_reply"] = reply_text
                data["admin_replied_at"] = timezone.now() if reply_text else None
            for attr, val in data.items():
                setattr(instance, attr, val)
            instance.save()
        else:
            write_ser = FoodReviewWriteSerializer(
                instance, data=request.data, partial=partial
            )
            write_ser.is_valid(raise_exception=True)
            for attr, val in write_ser.validated_data.items():
                setattr(instance, attr, val)
            if not instance.is_verified_purchase:
                instance.is_verified_purchase = user_has_verified_purchase(
                    request.user, instance.food_item
                )
            instance.save()

        refreshed = self.get_queryset().get(pk=instance.pk)
        return Response(
            FoodReviewSerializer(refreshed, context=self.get_serializer_context()).data,
            status=status.HTTP_200_OK,
        )

    def partial_update(self, request, *args, **kwargs):
        kwargs["partial"] = True
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        if not request.user or not request.user.is_authenticated:
            raise NotAuthenticated("Authentication credentials were not provided.")
        instance = self.get_object()
        if not request.user.is_admin_role and instance.user_id != request.user.id:
            raise PermissionDenied("You do not have permission to delete this review.")
        if is_demo_mode() and instance.user_id != request.user.id:
            raise_demo_blocked(
                "Deleting seeded customer reviews is disabled. You can still toggle Hide/Publish or post a kitchen reply"
            )
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(
        detail=True,
        methods=["post"],
        url_path="helpful",
        permission_classes=[IsAuthenticated],
    )
    def helpful(self, request, pk=None):
        """Toggle a 'Helpful' upvote on an approved review (prevents self-voting)."""
        review = self.get_object()
        if not review.is_approved:
            raise ValidationError({"detail": "Cannot vote on an unpublished review."})
        if review.user_id == request.user.id:
            raise ValidationError({"detail": "You cannot mark your own review as helpful."})

        if review.helpful_voters.filter(pk=request.user.pk).exists():
            review.helpful_voters.remove(request.user)
            is_helpful = False
        else:
            review.helpful_voters.add(request.user)
            is_helpful = True

        return Response(
            {
                "review_id": review.id,
                "helpful_count": review.helpful_voters.count(),
                "is_helpful": is_helpful,
            },
            status=status.HTTP_200_OK,
        )


class FoodAddOnViewSet(viewsets.ModelViewSet):
    """Public read / Admin CRUD for reusable dish add-ons."""

    permission_classes = [IsAdminOrReadOnly]
    serializer_class = FoodAddOnSerializer
    filterset_fields = ["is_available"]
    search_fields = ["name"]
    ordering_fields = ["name", "price", "created_at"]
    pagination_class = None

    def get_queryset(self):
        qs = FoodAddOn.objects.annotate(
            food_count=Count("food_items", distinct=True)
        ).order_by("name")
        user = self.request.user
        is_privileged = bool(
            user
            and user.is_authenticated
            and (user.is_admin_role or user.is_staff_role)
        )
        if not is_privileged:
            qs = qs.filter(is_available=True)
        return qs

    def perform_destroy(self, instance):
        if is_demo_mode() and instance.name in CORE_DEMO_ADDON_NAMES:
            raise_demo_blocked(
                f"Deleting core add-on '{instance.name}' is disabled. Create a new add-on to test deletion"
            )
        instance.delete()
