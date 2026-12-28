from decimal import Decimal

import pytest
from django.core.management import call_command

from menu.models import FoodItem, FoodReview
from orders.models import Order, OrderItem, Payment


@pytest.mark.django_db
class TestFoodReviewsAndModeration:
    def test_review_lifecycle_verified_purchase_helpful_and_admin_moderation(
        self, api_client, users, catalog
    ):
        pizza = catalog["margherita"]
        burger = catalog["cola"]
        alice = users["alice"]
        bob = users["bob"]
        admin = users["admin"]

        # Create a completed order for Alice containing pizza so she gets Verified Order status
        order = Order.objects.create(
            customer=alice,
            order_type=Order.OrderType.TAKEAWAY,
            subtotal=pizza.price,
            total_amount=pizza.price,
            status=Order.OrderStatus.COMPLETED,
        )
        OrderItem.objects.create(
            order=order,
            food_item=pizza,
            food_name=pizza.name,
            quantity=1,
            unit_price=pizza.price,
        )
        Payment.objects.create(
            order=order,
            payment_method=Payment.PaymentMethod.CASH,
            payment_status=Payment.PaymentStatus.PAID,
            amount=pizza.price,
        )

        # Anonymous cannot create a review, but can read
        assert api_client.get(f"/api/foods/{pizza.id}/reviews/").status_code == 200
        assert (
            api_client.post(
                f"/api/foods/{pizza.id}/reviews/",
                {"rating": 5, "comment": "Great wood-fired pizza!"},
                format="json",
            ).status_code
            == 401
        )

        # Alice posts review -> automatically verified
        api_client.force_authenticate(user=alice)
        create_res = api_client.post(
            f"/api/foods/{pizza.id}/reviews/",
            {
                "rating": 5,
                "title": "Crisp wood-fired perfection",
                "comment": "Best stone-baked pizza in town, arrived piping hot!",
            },
            format="json",
        )
        assert create_res.status_code == 201
        alice_review_id = create_res.data["id"]
        assert create_res.data["is_verified_purchase"] is True
        assert create_res.data["is_approved"] is True

        # Duplicate review by same user on same dish is rejected
        dup_res = api_client.post(
            f"/api/foods/{pizza.id}/reviews/",
            {"rating": 4, "comment": "Trying to review twice."},
            format="json",
        )
        assert dup_res.status_code == 400

        # Bob hasn't ordered pizza -> unverified review; Bob also cannot edit Alice's review
        api_client.force_authenticate(user=bob)
        assert (
            api_client.patch(
                f"/api/reviews/{alice_review_id}/",
                {"comment": "Hijacking Alice's review"},
                format="json",
            ).status_code
            == 403
        )
        bob_res = api_client.post(
            f"/api/foods/{pizza.id}/reviews/",
            {
                "rating": 3,
                "title": "Good flavor",
                "comment": "Tasty crust though slightly spicy for my preference.",
            },
            format="json",
        )
        assert bob_res.status_code == 201
        bob_review_id = bob_res.data["id"]
        assert bob_res.data["is_verified_purchase"] is False

        # Helpful vote: Bob can mark Alice's review helpful, cannot vote on his own
        self_vote = api_client.post(f"/api/reviews/{bob_review_id}/helpful/")
        assert self_vote.status_code == 400

        helpful_on = api_client.post(f"/api/reviews/{alice_review_id}/helpful/")
        assert helpful_on.status_code == 200
        assert helpful_on.data["is_helpful"] is True
        assert helpful_on.data["helpful_count"] == 1

        # Summary endpoint & FoodItem rating annotations + Highest Rated ordering
        summary_res = api_client.get(f"/api/foods/{pizza.id}/reviews/?sort=helpful")
        assert summary_res.status_code == 200
        assert summary_res.data["average_rating"] == 4.0
        assert summary_res.data["review_count"] == 2
        assert summary_res.data["rating_breakdown"] == {
            "5": 1,
            "4": 0,
            "3": 1,
            "2": 0,
            "1": 0,
        }
        assert summary_res.data["reviews"][0]["id"] == alice_review_id

        # Filter by verified=true returns only Alice's review
        ver_res = api_client.get(f"/api/foods/{pizza.id}/reviews/?verified=true")
        assert len(ver_res.data["reviews"]) == 1
        assert ver_res.data["reviews"][0]["id"] == alice_review_id

        # Foods list exposes average_rating & sorts highest rated first
        foods_res = api_client.get("/api/foods/?ordering=-average_rating")
        assert foods_res.status_code == 200
        assert foods_res.data[0]["id"] == pizza.id
        assert foods_res.data[0]["average_rating"] == 4.0
        assert foods_res.data[0]["review_count"] == 2

        # Owner edits own review (Bob updates 3 -> 4)
        edit_res = api_client.patch(
            f"/api/reviews/{bob_review_id}/",
            {"rating": 4, "comment": "Reheated nicely and actually loved the spice!"},
            format="json",
        )
        assert edit_res.status_code == 200
        assert edit_res.data["rating"] == 4

        # Admin hides Bob's review & posts official reply on Alice's review
        api_client.force_authenticate(user=admin)
        hide_res = api_client.patch(
            f"/api/reviews/{bob_review_id}/",
            {"is_approved": False},
            format="json",
        )
        assert hide_res.status_code == 200
        assert hide_res.data["is_approved"] is False

        reply_res = api_client.patch(
            f"/api/reviews/{alice_review_id}/",
            {"admin_reply": "Thank you Alice! See you again at Saffron Lounge."},
            format="json",
        )
        assert reply_res.status_code == 200
        assert reply_res.data["admin_reply"] == "Thank you Alice! See you again at Saffron Lounge."
        assert reply_res.data["admin_replied_at"] is not None

        # Public summary now excludes Bob's hidden review -> average_rating jumps to 5.0
        api_client.force_authenticate(user=None)
        pub_summary = api_client.get(f"/api/foods/{pizza.id}/reviews/")
        assert pub_summary.data["review_count"] == 1
        assert pub_summary.data["average_rating"] == 5.0
        assert pub_summary.data["reviews"][0]["admin_reply"] == (
            "Thank you Alice! See you again at Saffron Lounge."
        )

        # Admin deletes review cleanly
        api_client.force_authenticate(user=admin)
        assert api_client.delete(f"/api/reviews/{bob_review_id}/").status_code == 204
        assert not FoodReview.objects.filter(pk=bob_review_id).exists()
        assert burger.reviews.count() == 0

    def test_seed_demo_data_populates_compliant_reviews_idempotently(self, db):
        call_command("seed_demo_data")
        total_foods = FoodItem.objects.count()
        first_reviews_count = FoodReview.objects.count()
        assert total_foods >= 30
        assert first_reviews_count >= total_foods * 3

        # Every seeded dish has at least 3 approved reviews and zero restricted meat terms
        for food in FoodItem.objects.all():
            assert food.reviews.filter(is_approved=True).count() >= 3

        for title, comment, reply in FoodReview.objects.values_list(
            "title", "comment", "admin_reply"
        ):
            combined = f"{title} {comment} {reply}".lower()
            for restricted in ("beef", "pork", "bacon", "wagyu", "pepperoni"):
                assert restricted not in combined

        # Second run is strictly idempotent
        call_command("seed_demo_data")
        assert FoodReview.objects.count() == first_reviews_count
