from django.db import migrations, models


def deduplicate_and_link_addons(apps, schema_editor):
    FoodAddOn = apps.get_model("menu", "FoodAddOn")
    FoodItem = apps.get_model("menu", "FoodItem")
    CartItem = apps.get_model("orders", "CartItem")

    canonical_by_name = {}
    duplicate_ids = []

    for addon in FoodAddOn.objects.all().order_by("id"):
        key = addon.name.strip()
        canonical = canonical_by_name.get(key)
        if canonical is None:
            canonical = addon
            canonical_by_name[key] = canonical
        else:
            # Remap any cart items referencing this duplicate add-on
            for cart_item in CartItem.objects.filter(addons=addon):
                cart_item.addons.remove(addon)
                cart_item.addons.add(canonical)
            duplicate_ids.append(addon.id)

        if addon.food_item_id:
            try:
                food = FoodItem.objects.get(pk=addon.food_item_id)
                food.addons.add(canonical)
            except FoodItem.DoesNotExist:
                pass

    if duplicate_ids:
        FoodAddOn.objects.filter(id__in=duplicate_ids).delete()


class Migration(migrations.Migration):
    atomic = False

    dependencies = [
        ("menu", "0003_foodaddon"),
        ("orders", "0004_remove_cartitem_unique_cart_food_item_and_more"),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name="foodaddon",
            name="unique_food_addon_name",
        ),
        migrations.AlterField(
            model_name="foodaddon",
            name="food_item",
            field=models.ForeignKey(
                on_delete=models.deletion.CASCADE,
                related_name="legacy_addons",
                to="menu.fooditem",
            ),
        ),
        migrations.AddField(
            model_name="fooditem",
            name="addons",
            field=models.ManyToManyField(
                blank=True,
                related_name="food_items",
                to="menu.foodaddon",
            ),
        ),
        migrations.RunPython(deduplicate_and_link_addons, migrations.RunPython.noop),
        migrations.RemoveField(
            model_name="foodaddon",
            name="food_item",
        ),
        migrations.AlterField(
            model_name="foodaddon",
            name="name",
            field=models.CharField(max_length=120, unique=True),
        ),
    ]
