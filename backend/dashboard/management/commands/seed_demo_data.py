import re
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.utils import timezone

from menu.models import Category, FoodItem
from orders.models import Order, OrderItem, Payment
from tables.models import RestaurantTable

User = get_user_model()

SEED_FOOD_ASSETS_DIR = (
    Path(__file__).resolve().parent.parent.parent / "seed_assets" / "foods"
)


def slugify_food_filename(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", title.lower()).strip("_")


def load_food_photo(title: str) -> ContentFile | None:
    slug = slugify_food_filename(title)
    for ext in ("jpg", "jpeg", "png", "webp"):
        candidate = SEED_FOOD_ASSETS_DIR / f"{slug}.{ext}"
        if candidate.exists():
            return ContentFile(candidate.read_bytes(), name=f"{slug}.{ext}")
    return None


class Command(BaseCommand):
    help = "Seeds demo users, categories, menu items with realistic AI food photos, tables, and sample orders."

    def add_arguments(self, parser):
        parser.add_argument(
            "--refresh-images",
            action="store_true",
            help="Re-attach seed food photography and remove legacy low-quality cartoon images.",
        )

    def handle(self, *args, **options):
        refresh_images = options.get("refresh_images", False)
        self.stdout.write("Seeding Restaurant Management System demo data...")

        admin_user, created = User.objects.get_or_create(
            username="admin",
            defaults={
                "email": "admin@saffronlounge.local",
                "first_name": "Alex",
                "last_name": "Morgan",
                "role": User.Role.ADMIN,
                "phone": "+1-555-0100",
                "address": "100 Culinary Blvd, Suite 1",
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if created:
            admin_user.set_password("Admin@1234")
            admin_user.save()
        elif admin_user.email == "admin@savoryflow.local":
            admin_user.email = "admin@saffronlounge.local"
            admin_user.save(update_fields=["email"])

        staff_user, created = User.objects.get_or_create(
            username="staff",
            defaults={
                "email": "staff@saffronlounge.local",
                "first_name": "Jamie",
                "last_name": "Chen",
                "role": User.Role.STAFF,
                "phone": "+1-555-0101",
                "address": "24 Kitchen Lane",
            },
        )
        if created:
            staff_user.set_password("Staff@1234")
            staff_user.save()
        elif staff_user.email == "staff@savoryflow.local":
            staff_user.email = "staff@saffronlounge.local"
            staff_user.save(update_fields=["email"])

        customer1, created = User.objects.get_or_create(
            username="customer",
            defaults={
                "email": "customer@saffronlounge.local",
                "first_name": "John",
                "last_name": "Doe",
                "role": User.Role.CUSTOMER,
                "phone": "+1-555-0199",
                "address": "742 Evergreen Terrace, Apt 4B",
            },
        )
        if created:
            customer1.set_password("Customer@1234")
            customer1.save()
        else:
            updated_fields = []
            if customer1.email == "customer@savoryflow.local":
                customer1.email = "customer@saffronlounge.local"
                updated_fields.append("email")
            if customer1.first_name == "Jordan" and customer1.last_name == "Taylor":
                customer1.first_name = "John"
                customer1.last_name = "Doe"
                updated_fields.extend(["first_name", "last_name"])
            if updated_fields:
                customer1.save(update_fields=updated_fields)

        customer2, created = User.objects.get_or_create(
            username="sarah",
            defaults={
                "email": "sarah@saffronlounge.local",
                "first_name": "Sarah",
                "last_name": "Jenkins",
                "role": User.Role.CUSTOMER,
                "phone": "+1-555-0205",
                "address": "18 Oakwood Avenue",
            },
        )
        if created:
            customer2.set_password("Customer@1234")
            customer2.save()
        elif customer2.email == "sarah@savoryflow.local":
            customer2.email = "sarah@saffronlounge.local"
            customer2.save(update_fields=["email"])

        categories_spec = [
            ("Fast Food", "Crispy, golden crowd-pleasers made fresh to order.", "drumstick"),
            ("Pizza", "Artisan wood-fired pizzas crafted with 48-hour fermented dough.", "pizza"),
            ("Burger", "Juicy smashed and grilled gourmet burgers on toasted brioche.", "burger"),
            ("Drinks", "Handcrafted mocktails, specialty coffees, and chilled refreshments.", "cup-soda"),
            ("Desserts", "Decadent house-made pastries, cakes, and sweet finales.", "cake-slice"),
            ("Rice and Meals", "Hearty signature rice bowls, grilled platters, and chef specials.", "soup"),
        ]
        valid_icons = {choice[0] for choice in Category.ICON_CHOICES}
        categories = {}
        for name, desc, icon in categories_spec:
            cat, created = Category.objects.get_or_create(
                name=name,
                defaults={"description": desc, "icon": icon},
            )
            if not created and (not cat.icon or cat.icon == "utensils" or cat.icon not in valid_icons):
                cat.icon = icon
                cat.save(update_fields=["icon", "updated_at"])
            categories[name] = cat

        legacy_renames = {
            "Smoky Pepperoni Honey Pizza": "BBQ Smoked Chicken Pizza",
            "Double Smash Brioche Burger": "Double Smash Mutton Burger",
            "Black Truffle Wagyu Burger": "Black Truffle Mutton Burger",
            "Spiced Lamb Biryani Bowl": "Spiced Mutton Biryani Bowl",
        }
        for old_name, new_name in legacy_renames.items():
            old_food = FoodItem.objects.filter(name=old_name).first()
            if old_food and not FoodItem.objects.filter(name=new_name).exists():
                old_food.name = new_name
                old_food.save(update_fields=["name"])
            OrderItem.objects.filter(food_name=old_name).update(food_name=new_name)

        foods_spec = [
            # Pizza (5)
            (
                "Margherita Classica Pizza",
                "Pizza",
                "14.50",
                True,
                True,
                18,
                "<p>Hand-stretched 48-hour fermented Neapolitan dough baked in a blazing wood-fired oven until blistered and crisp. Topped with crushed <strong>San Marzano tomatoes</strong>, creamy buffalo mozzarella pools, hand-torn sweet basil leaves, and a finishing drizzle of cold-pressed extra-virgin olive oil.</p>",
            ),
            (
                "BBQ Smoked Chicken Pizza",
                "Pizza",
                "16.90",
                True,
                True,
                20,
                "<p>Wood-fired artisan crust brushed with hickory-smoked barbecue sauce and layered with <strong>char-grilled smoky chicken strips</strong>, sweet caramelized red onion rings, and golden melted mozzarella. Finished fresh out of the oven with chopped garden cilantro and a light sweet-chili glaze.</p>",
            ),
            (
                "Chicken Tikka Tandoori Pizza",
                "Pizza",
                "17.50",
                True,
                True,
                20,
                "<p>A bold fusion of crisp stone-baked crust and classic clay-oven spices featuring <strong>marinated tandoori chicken cubes</strong>, charred red and yellow bell peppers, and thinly sliced red onions over rich spiced tomato sauce. Crowned with bubbling mozzarella and a cooling mint-herb yogurt drizzle.</p>",
            ),
            (
                "Spicy Peri-Peri Chicken Pizza",
                "Pizza",
                "16.50",
                True,
                False,
                19,
                "<p>Fiery flame-grilled <strong>peri-peri chicken strips</strong> layered over seasoned tomato sauce, melted mozzarella, sliced green jalapeños, and sweet golden corn kernels. Balanced with fresh cilantro and a crisp, airy golden crust for spice lovers.</p>",
            ),
            (
                "Four Cheese & Herb Alfredo Pizza",
                "Pizza",
                "15.90",
                True,
                False,
                18,
                "<p>A velvety roasted-garlic <strong>alfredo cream base</strong> topped with an indulgent quartet of mozzarella, aged sharp cheddar, nutty parmesan, and creamy provolone. Baked until golden and fragrant with slow-roasted garlic cloves and fresh thyme leaves.</p>",
            ),
            # Burger (5)
            (
                "Double Smash Mutton Burger",
                "Burger",
                "13.50",
                True,
                True,
                14,
                "<p>Two lacy-edged, flat-top seared <strong>spiced mutton smash patties</strong> layered with double melted aged cheddar, slow-caramelized sweet onions, crisp leaf lettuce, and tangy house dill pickles. Served inside a warm butter-toasted sesame brioche bun with our signature smoky bistro sauce.</p>",
            ),
            (
                "Crispy Nashville Chicken Burger",
                "Burger",
                "12.90",
                True,
                True,
                15,
                "<p>Double-dredged buttermilk fried chicken breast fried to a shattering golden crunch and brushed with <strong>spiced Nashville cayenne glaze</strong>. Balanced with cool, creamy house coleslaw and thick crinkle-cut dill pickles inside a pillowy toasted brioche bun.</p>",
            ),
            (
                "Smoky BBQ Grilled Chicken Burger",
                "Burger",
                "13.20",
                True,
                True,
                15,
                "<p>Tender marinated chicken breast fillet char-grilled over open flame and glazed in <strong>rich smoky hickory BBQ sauce</strong>. Stacked with melted cheddar cheese, crispy beer-battered onion rings, and crisp green lettuce on a toasted brioche bun.</p>",
            ),
            (
                "Spicy Mutton Cheese Melt",
                "Burger",
                "14.90",
                True,
                False,
                16,
                "<p>A thick, juicy <strong>herb-and-spice minced mutton patty</strong> seared to perfection and draped in double melted Monterey Jack cheese. Finished with caramelized grilled onions and smoky chipotle mayo on a toasted artisanal brioche bun.</p>",
            ),
            (
                "Black Truffle Mutton Burger",
                "Burger",
                "21.00",
                False,
                False,
                20,
                "<p>Limited seasonal fine-dining creation crafted with a thick <strong>gourmet seared mutton patty</strong>, melted Alpine gruyere cheese, and glossy black truffle aioli. Topped with braised shallots and peppery baby arugula on a dark toasted brioche bun.</p>",
            ),
            # Fast Food (5)
            (
                "Honey Garlic Chicken Wings",
                "Fast Food",
                "11.50",
                True,
                True,
                16,
                "<p>Eight crispy double-fried jumbo chicken wings tossed in our glossy <strong>roasted garlic, ginger, and wildflower honey glaze</strong>. Garnished with toasted white and black sesame seeds and crisp sliced scallions for an irresistible sweet-and-savory crunch.</p>",
            ),
            (
                "Golden Chicken Tenders & Dip",
                "Fast Food",
                "10.50",
                True,
                False,
                12,
                "<p>Five whole-muscle chicken breast tenders marinated overnight in seasoned buttermilk and fried to a crisp golden crust. Served hot on a rustic board with house-made <strong>tangy honey mustard</strong> and creamy roasted garlic herb dipping sauces.</p>",
            ),
            (
                "Cheesy Garlic Mozzarella Sticks",
                "Fast Food",
                "7.50",
                True,
                False,
                10,
                "<p>Six generous mozzarella batons coated in crispy <strong>Italian herb-and-parmesan breadcrumbs</strong> and fried until bubbling and molten inside. Paired with a warm ramekin of slow-simmered basil marinara sauce for dipping.</p>",
            ),
            (
                "Crispy Cajun Fries Basket",
                "Fast Food",
                "5.50",
                True,
                False,
                8,
                "<p>Hand-cut russet potatoes double-cooked for maximum crunch and tossed immediately in bold <strong>smoked paprika Cajun seasoning</strong> and sea salt. Served in a parchment-lined basket alongside a chilled roasted-garlic chive dip.</p>",
            ),
            (
                "Peri-Peri Loaded Chicken Fries",
                "Fast Food",
                "9.90",
                True,
                False,
                12,
                "<p>Crispy golden seasoned fries piled high and crowned with <strong>crunchy peri-peri popcorn chicken</strong>, rich warm aged-cheddar cheese sauce, and pickled jalapeño slices. Finished with smoky spice dust and fresh scallions—ideal for sharing.</p>",
            ),
            # Rice and Meals (5)
            (
                "Herb Grilled Salmon Rice Bowl",
                "Rice and Meals",
                "19.50",
                True,
                True,
                22,
                "<p>Pan-seared Norwegian salmon fillet with a crisp golden skin, glazed in <strong>lemon-dill herb butter</strong> and served over steaming fragrant jasmine herb rice. Paired with charred tenderstem broccolini and fresh lemon wedges for a balanced, wholesome entrée.</p>",
            ),
            (
                "Teriyaki Glazed Chicken Platter",
                "Rice and Meals",
                "15.90",
                True,
                False,
                18,
                "<p>Succulent char-grilled boneless chicken thighs basted in house-brewed <strong>sweet soy-ginger teriyaki reduction</strong> and toasted sesame seeds. Plated with fluffy steamed rice and crisp wok-seared sesame seasonal greens.</p>",
            ),
            (
                "Spiced Mutton Biryani Bowl",
                "Rice and Meals",
                "17.50",
                True,
                False,
                25,
                "<p>Long-grain saffron basmati rice layered with <strong>slow-braised tender mutton</strong> infused with cardamom, star anise, and caramelized shallots. Topped with crispy golden fried onions, fresh mint, and served alongside cooling cucumber raita.</p>",
            ),
            (
                "Hyderabadi Chicken Dum Biryani",
                "Rice and Meals",
                "15.50",
                True,
                False,
                24,
                "<p>Traditional slow-sealed <em>dum</em> cooked saffron basmati rice steamed over <strong>yogurt-and-spice marinated chicken</strong>, fragrant mint, and roasted cashews. Accompanied by chilled spiced cucumber raita for an authentic royal feast.</p>",
            ),
            (
                "Mutton Rogan Josh & Garlic Naan Platter",
                "Rice and Meals",
                "18.90",
                True,
                False,
                25,
                "<p>Rich Kashmiri-inspired curry featuring <strong>fork-tender mutton simmered slowly</strong> in toasted fennel, Kashmiri chili, and aromatic whole spices. Served complete with blistered buttered garlic naan bread and fragrant cumin jeera rice.</p>",
            ),
            # Drinks (4)
            (
                "Mango Passionfruit Sparkler",
                "Drinks",
                "5.90",
                True,
                False,
                5,
                "<p>A bright, tropical refresher blending velvety <strong>Alfonso mango puree</strong> and tangy passionfruit nectar over crystal-clear ice. Topped with chilled sparkling soda, a fresh lime wheel, and bruised garden mint leaves.</p>",
            ),
            (
                "Iced Belgian Mocha Latte",
                "Drinks",
                "5.20",
                True,
                False,
                5,
                "<p>Double-shot freshly pulled dark-roast espresso swirled into <strong>rich Belgian dark chocolate ganache</strong> and chilled creamy milk over ice. Lightly dusted with Dutch cocoa for a smooth, energizing café treat.</p>",
            ),
            (
                "Classic Mint Mojito Cooler",
                "Drinks",
                "4.90",
                True,
                False,
                5,
                "<p>Freshly muddled garden spearmint leaves, zesty hand-pressed lime juice, and pure raw cane syrup poured over crushed ice. Finished with crisp sparkling soda for an ultra-refreshing palate cleanser.</p>",
            ),
            (
                "Strawberry Cream Milkshake",
                "Drinks",
                "6.50",
                True,
                False,
                6,
                "<p>Thick, creamy Madagascar vanilla bean ice cream hand-spun with <strong>sweet macerated ripe strawberries</strong> and chilled milk. Crowned with a cloud of whipped cream, berry drizzle, and a fresh strawberry.</p>",
            ),
            # Desserts (4)
            (
                "Warm Molten Chocolate Lava Cake",
                "Desserts",
                "8.90",
                True,
                True,
                14,
                "<p>Baked-to-order <strong>70% dark Belgian chocolate cake</strong> with a delicate crisp exterior that opens to reveal a warm, flowing fudge ganache center. Served alongside a velvety scoop of Madagascar vanilla bean ice cream and powdered sugar dusting.</p>",
            ),
            (
                "Basque Burnt Cheesecake",
                "Desserts",
                "8.50",
                True,
                False,
                10,
                "<p>Authentic San Sebastián-style crustless cheesecake baked at high heat for a <strong>deeply caramelized mahogany top</strong> and an impossibly creamy, custard-like center. Paired with tart house-simmered wild berry compote.</p>",
            ),
            (
                "Classic Espresso Tiramisu",
                "Desserts",
                "9.20",
                True,
                False,
                10,
                "<p>Delicate Italian savoiardi ladyfingers soaked in freshly brewed dark espresso and layered with <strong>silky whipped mascarpone zabaglione cream</strong>. Chilled to perfection and generously dusted with bitter-sweet Dutch cocoa powder.</p>",
            ),
            (
                "Salted Caramel Brownie Sundae",
                "Desserts",
                "8.90",
                True,
                False,
                12,
                "<p>Warm, intensely fudgy double-chocolate walnut brownie crowned with a melting scoop of <strong>Madagascar vanilla ice cream</strong>. Finished with ribbons of house-cooked sea-salt caramel sauce and toasted nut crumble.</p>",
            ),
        ]

        food_objs = {}
        for name, cat_name, price, available, featured, prep, desc in foods_spec:
            food, f_created = FoodItem.objects.get_or_create(
                name=name,
                defaults={
                    "category": categories[cat_name],
                    "price": Decimal(price),
                    "is_available": available,
                    "is_featured": featured,
                    "preparation_time": prep,
                    "description": desc,
                },
            )

            fields_to_update = []
            if not f_created:
                if food.description != desc:
                    food.description = desc
                    fields_to_update.append("description")
                if food.is_featured != featured:
                    food.is_featured = featured
                    fields_to_update.append("is_featured")
                if fields_to_update:
                    food.save(update_fields=fields_to_update)

            photo = load_food_photo(name)

            if photo is not None:
                expected_rel_path = f"foods/{photo.name}"
                file_missing = bool(food.image and not food.image.storage.exists(food.image.name))
                if (
                    f_created
                    or not food.image
                    or food.image.name != expected_rel_path
                    or file_missing
                    or refresh_images
                ):
                    if food.image:
                        food.image.delete(save=False)
                    food.image.save(photo.name, photo, save=True)
            elif food.image:
                # Purge any legacy low-quality image when no realistic AI seed asset exists
                food.image.delete(save=True)

            food_objs[name] = food

        tables_spec = [
            ("T-01", 2, RestaurantTable.TableStatus.AVAILABLE, "Window Side"),
            ("T-02", 2, RestaurantTable.TableStatus.AVAILABLE, "Window Side"),
            ("T-03", 4, RestaurantTable.TableStatus.OCCUPIED, "Main Dining"),
            ("T-04", 4, RestaurantTable.TableStatus.AVAILABLE, "Main Dining"),
            ("T-05", 6, RestaurantTable.TableStatus.RESERVED, "Garden Patio"),
            ("T-06", 6, RestaurantTable.TableStatus.AVAILABLE, "Garden Patio"),
            ("T-07", 8, RestaurantTable.TableStatus.AVAILABLE, "VIP Lounge"),
            ("T-08", 4, RestaurantTable.TableStatus.AVAILABLE, "Main Dining"),
            ("T-09", 2, RestaurantTable.TableStatus.AVAILABLE, "Window Side"),
            ("T-10", 4, RestaurantTable.TableStatus.OCCUPIED, "Window Side"),
            ("T-11", 4, RestaurantTable.TableStatus.AVAILABLE, "Main Dining"),
            ("T-12", 6, RestaurantTable.TableStatus.AVAILABLE, "Main Dining"),
            ("T-13", 2, RestaurantTable.TableStatus.AVAILABLE, "Garden Patio"),
            ("T-14", 4, RestaurantTable.TableStatus.RESERVED, "Garden Patio"),
            ("T-15", 6, RestaurantTable.TableStatus.AVAILABLE, "VIP Lounge"),
            ("T-16", 10, RestaurantTable.TableStatus.AVAILABLE, "VIP Lounge"),
        ]
        table_objs = {}
        for t_num, cap, status, loc in tables_spec:
            tbl, _ = RestaurantTable.objects.get_or_create(
                table_number=t_num,
                defaults={"seating_capacity": cap, "status": status, "location": loc},
            )
            table_objs[t_num] = tbl

        if not Order.objects.exists():
            now = timezone.now()
            sample_orders = [
                (
                    customer1,
                    None,
                    Order.OrderType.TAKEAWAY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.CARD,
                    Payment.PaymentStatus.PAID,
                    now - timedelta(days=3),
                    [("Margherita Classica Pizza", 2), ("Mango Passionfruit Sparkler", 2)],
                ),
                (
                    customer2,
                    None,
                    Order.OrderType.DELIVERY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.MOBILE_BANKING,
                    Payment.PaymentStatus.PAID,
                    now - timedelta(days=2),
                    [("Herb Grilled Salmon Rice Bowl", 1), ("Warm Molten Chocolate Lava Cake", 2)],
                ),
                (
                    customer1,
                    None,
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PAID,
                    now - timedelta(days=1),
                    [("Double Smash Mutton Burger", 2), ("Crispy Cajun Fries Basket", 2), ("Iced Belgian Mocha Latte", 2)],
                ),
                (
                    customer2,
                    None,
                    Order.OrderType.TAKEAWAY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.CARD,
                    Payment.PaymentStatus.PAID,
                    now - timedelta(hours=3),
                    [("BBQ Smoked Chicken Pizza", 1), ("Honey Garlic Chicken Wings", 1)],
                ),
                (
                    customer1,
                    table_objs["T-03"],
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.PREPARING,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PENDING,
                    now - timedelta(minutes=25),
                    [("Spiced Mutton Biryani Bowl", 1), ("Mango Passionfruit Sparkler", 1)],
                ),
                (
                    customer2,
                    None,
                    Order.OrderType.DELIVERY,
                    Order.OrderStatus.CANCELLED,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PENDING,
                    now - timedelta(days=1, hours=4),
                    [("Teriyaki Glazed Chicken Platter", 1)],
                ),
            ]

            for cust, tbl, o_type, o_status, p_method, p_status, ts, item_pairs in sample_orders:
                subtotal = sum(
                    (food_objs[f_name].price * qty for f_name, qty in item_pairs),
                    Decimal("0.00"),
                )
                ord_obj = Order.objects.create(
                    customer=cust,
                    table=tbl,
                    order_type=o_type,
                    subtotal=subtotal,
                    total_amount=subtotal,
                    status=o_status,
                    delivery_address=cust.address if o_type == Order.OrderType.DELIVERY else "",
                )
                Order.objects.filter(pk=ord_obj.pk).update(created_at=ts, updated_at=ts)

                for f_name, qty in item_pairs:
                    f_obj = food_objs[f_name]
                    OrderItem.objects.create(
                        order=ord_obj,
                        food_item=f_obj,
                        food_name=f_obj.name,
                        quantity=qty,
                        unit_price=f_obj.price,
                    )

                pay = Payment.objects.create(
                    order=ord_obj,
                    payment_method=p_method,
                    payment_status=p_status,
                    amount=subtotal,
                    transaction_reference=f"SEED-{ord_obj.order_number[-6:]}" if p_status == Payment.PaymentStatus.PAID else "",
                    paid_at=ts if p_status == Payment.PaymentStatus.PAID else None,
                )
                Payment.objects.filter(pk=pay.pk).update(created_at=ts, updated_at=ts)

        self.stdout.write(self.style.SUCCESS("Demo data seeded successfully."))
