from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from orders.queries import sum_decimal, valid_sales_q

from .permissions import IsAdminRole
from .serializers import (
    AdminUserUpdateSerializer,
    BulkUserStatusSerializer,
    ChangePasswordSerializer,
    LoginSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    UserSerializer,
)

User = get_user_model()


def annotate_user_metrics(queryset):
    return queryset.annotate(
        orders_count=Count("orders", distinct=True),
        total_spent=sum_decimal("orders__total_amount", filter=valid_sales_q("orders__")),
    )


def get_tokens_for_user(user) -> dict:
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    refresh["username"] = user.username
    return {
        "refresh": str(refresh),
        "access": str(refresh.access_token),
    }


class RegisterAPIView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        tokens = get_tokens_for_user(user)
        return Response(
            {
                "message": "Registration successful.",
                "user": UserSerializer(user).data,
                **tokens,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginAPIView(APIView):
    permission_classes = [AllowAny]
    serializer_class = LoginSerializer

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        annotated_user = annotate_user_metrics(User.objects.filter(pk=user.pk)).first()
        tokens = get_tokens_for_user(user)
        return Response(
            {
                "message": "Login successful.",
                "user": UserSerializer(annotated_user).data,
                **tokens,
            },
            status=status.HTTP_200_OK,
        )


class LogoutAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except TokenError:
                pass
        return Response({"message": "Logged out successfully."}, status=status.HTTP_200_OK)


class ProfileAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = annotate_user_metrics(User.objects.filter(pk=request.user.pk)).first()
        return Response(UserSerializer(user).data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(
            request.user,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        user = annotate_user_metrics(User.objects.filter(pk=request.user.pk)).first()
        return Response(UserSerializer(user).data)


class ChangePasswordAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        return Response({"message": "Password updated successfully."}, status=status.HTTP_200_OK)


class CustomerManagementViewSet(viewsets.ModelViewSet):
    """
    Admin endpoint to inspect and manage customers and staff accounts.
    """

    permission_classes = [IsAdminRole]
    serializer_class = AdminUserUpdateSerializer
    filterset_fields = ["role", "is_active"]
    search_fields = ["username", "email", "first_name", "last_name", "phone"]
    ordering_fields = ["date_joined", "username", "orders_count", "total_spent"]
    http_method_names = ["get", "patch", "put", "delete", "head", "options"]

    def get_queryset(self):
        return annotate_user_metrics(User.objects.all()).order_by("-date_joined")

    def perform_update(self, serializer):
        instance = self.get_object()
        if instance.pk == self.request.user.pk:
            new_role = serializer.validated_data.get("role", instance.role)
            new_active = serializer.validated_data.get("is_active", instance.is_active)
            if new_role != User.Role.ADMIN or not new_active:
                raise ValidationError({"detail": "You cannot deactivate or remove admin privileges from your own account."})
        serializer.save()

    def perform_destroy(self, instance):
        if instance.pk == self.request.user.pk:
            raise ValidationError({"detail": "You cannot delete your own administrator account."})
        instance.delete()

    @action(
        detail=False,
        methods=["patch"],
        url_path="bulk-status",
        permission_classes=[IsAdminRole],
    )
    def bulk_status(self, request):
        """Atomically activate or disable multiple user accounts while protecting the active admin."""
        serializer = BulkUserStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ids = serializer.validated_data["ids"]
        is_active = serializer.validated_data["is_active"]

        if not is_active and request.user.pk in ids:
            raise ValidationError(
                {"detail": "You cannot deactivate your own administrator account."}
            )

        with transaction.atomic():
            users = User.objects.filter(id__in=ids)
            found_ids = sorted(users.values_list("id", flat=True))
            users.update(is_active=is_active)

        return Response(
            {
                "updated": len(found_ids),
                "updated_ids": found_ids,
                "not_found_ids": sorted(set(ids) - set(found_ids)),
                "is_active": is_active,
            },
            status=status.HTTP_200_OK,
        )
