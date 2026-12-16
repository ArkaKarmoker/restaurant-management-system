from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("menu", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="category",
            name="icon",
            field=models.CharField(
                blank=True,
                choices=[
                    ("utensils", "Utensils & Dining"),
                    ("pizza", "Pizza"),
                    ("burger", "Burger"),
                    ("drumstick", "Fast Food & Chicken"),
                    ("soup", "Rice & Meals"),
                    ("cup-soda", "Drinks & Mocktails"),
                    ("coffee", "Coffee & Tea"),
                    ("cake-slice", "Desserts & Cakes"),
                    ("ice-cream-bowl", "Ice Cream & Gelato"),
                    ("flame", "Grill & BBQ"),
                    ("salad", "Salads & Greens"),
                    ("fish", "Seafood"),
                    ("croissant", "Bakery & Pastries"),
                    ("cooking-pot", "Curries & Bowls"),
                    ("chef-hat", "Chef Specials"),
                ],
                default="utensils",
                max_length=40,
            ),
        ),
    ]
