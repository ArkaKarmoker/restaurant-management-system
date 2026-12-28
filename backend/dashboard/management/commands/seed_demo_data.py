import re
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.utils import timezone

from config.cache_utils import (
    bump_menu_cache,
    invalidate_dashboard_cache,
    invalidate_settings_cache,
)
from menu.models import Category, FoodAddOn, FoodItem, FoodReview, FoodVariation
from orders.models import (
    Cart,
    CartItem,
    Coupon,
    Order,
    OrderItem,
    Payment,
    RestaurantSettings,
)
from tables.models import RestaurantTable

User = get_user_model()

SEED_FOOD_ASSETS_DIR = (
    Path(__file__).resolve().parent.parent.parent / "seed_assets" / "foods"
)

DHAKA_ADDRESS = (
    "Rupayan Shopping Square, Block-G, Basundhara RA, Dhaka - 1229, Bangladesh"
)
DHAKA_PHONE = "+880 1711-234890"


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
    help = (
        "Seeds commercial-grade Dhaka Bangladesh demo data: users, hierarchical "
        "categories & sub-categories, 34 dishes with realistic BDT prices & studio "
        "photos, reusable add-ons, tables, coupons, settings, and 22 sample orders."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--refresh-images",
            action="store_true",
            help="Re-attach seed food photography and remove legacy low-quality images.",
        )
        parser.add_argument(
            "--reset-demo",
            action="store_true",
            help=(
                "Sync existing food prices/sub-categories/settings to the latest Dhaka BDT "
                "showcase catalog and replace existing demo orders/coupons cleanly."
            ),
        )

    def handle(self, *args, **options):
        refresh_images = options.get("refresh_images", False)
        reset_demo = options.get("reset_demo", False)
        self.stdout.write("Seeding Saffron Lounge Dhaka (BDT) commercial demo data...")

        # ── 1. Users (Admin, Staff, & Realistic Dhaka Guests) ──────────────
        users_spec = [
            (
                "admin",
                "admin@saffronlounge.local",
                "Alex",
                "Morgan",
                User.Role.ADMIN,
                "Admin@1234",
                DHAKA_PHONE,
                DHAKA_ADDRESS,
                True,
                True,
            ),
            (
                "staff",
                "staff@saffronlounge.local",
                "Jamie",
                "Chen",
                User.Role.STAFF,
                "Staff@1234",
                "+880 1711-234891",
                "Road 4, Block-F, Bashundhara R/A, Dhaka - 1229",
                False,
                False,
            ),
            (
                "liam",
                "liam@saffronlounge.local",
                "Liam",
                "Parker",
                User.Role.STAFF,
                "Staff@1234",
                "+880 1819-445512",
                "Road 6, Block-D, Bashundhara R/A, Dhaka - 1229",
                False,
                False,
            ),
            (
                "customer",
                "customer@saffronlounge.local",
                "John",
                "Doe",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1715-880199",
                "House 18, Road 7, Block-C, Bashundhara R/A, Dhaka - 1229",
                False,
                False,
            ),
            (
                "sarah",
                "sarah@saffronlounge.local",
                "Sarah",
                "Jenkins",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1712-660205",
                "House 31, Road 11, Banani, Dhaka - 1213",
                False,
                False,
            ),
            (
                "oliver",
                "oliver@saffronlounge.local",
                "Oliver",
                "Bennett",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1711-902341",
                "House 24, Road 5, Block-G, Bashundhara R/A, Dhaka - 1229",
                False,
                False,
            ),
            (
                "emma",
                "emma@saffronlounge.local",
                "Emma",
                "Wilson",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1817-334910",
                "Apt 5B, Road 27, Gulshan-1, Dhaka - 1212",
                False,
                False,
            ),
            (
                "noah",
                "noah@saffronlounge.local",
                "Noah",
                "Mitchell",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1911-772104",
                "House 12, Road 9, Block-I, Bashundhara R/A, Dhaka - 1229",
                False,
                False,
            ),
            (
                "sophia",
                "sophia@saffronlounge.local",
                "Sophia",
                "Turner",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1612-558833",
                "House 9, Road 15, Sector 7, Uttara, Dhaka - 1230",
                False,
                False,
            ),
            (
                "james",
                "james@saffronlounge.local",
                "James",
                "Anderson",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1755-219084",
                "House 44, Lane 3, Baridhara DOHS, Dhaka - 1206",
                False,
                False,
                True,
            ),
            (
                "chloe",
                "chloe@saffronlounge.local",
                "Chloe",
                "Reynolds",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1719-340112",
                "Apt 6C, Road 6, Block-H, Bashundhara R/A, Dhaka - 1229",
                False,
                False,
                True,
            ),
            (
                "lucas",
                "lucas@saffronlounge.local",
                "Lucas",
                "Brooks",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1814-662901",
                "House 17, Road 12, Banani, Dhaka - 1213",
                False,
                False,
                True,
            ),
            (
                "mia",
                "mia@saffronlounge.local",
                "Mia",
                "Carter",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1916-445209",
                "Flat 3A, Road 8, Block-E, Bashundhara R/A, Dhaka - 1229",
                False,
                False,
                True,
            ),
            (
                "ethan",
                "ethan@saffronlounge.local",
                "Ethan",
                "Walker",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1611-889045",
                "House 29, Road 18, Gulshan-2, Dhaka - 1212",
                False,
                False,
                True,
            ),
            (
                "daniel",
                "daniel@saffronlounge.local",
                "Daniel",
                "Foster",
                User.Role.CUSTOMER,
                "Customer@1234",
                "+880 1750-112233",
                "House 5, Road 2, Sector 3, Uttara, Dhaka - 1230",
                False,
                False,
                False,
            ),
        ]

        if reset_demo:
            User.objects.filter(username__startswith="temp_guest_").delete()

        user_map = {}
        for row in users_spec:
            (
                username,
                email,
                first_name,
                last_name,
                role,
                password,
                phone,
                address,
                is_staff,
                is_superuser,
            ) = row[:10]
            is_active = row[10] if len(row) > 10 else True
            u_obj, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "email": email,
                    "first_name": first_name,
                    "last_name": last_name,
                    "role": role,
                    "phone": phone,
                    "address": address,
                    "is_staff": is_staff,
                    "is_superuser": is_superuser,
                    "is_active": is_active,
                },
            )
            if created:
                u_obj.set_password(password)
                u_obj.save()
            elif reset_demo:
                u_obj.email = email
                u_obj.first_name = first_name
                u_obj.last_name = last_name
                u_obj.role = role
                u_obj.phone = phone
                u_obj.address = address
                u_obj.is_staff = is_staff
                u_obj.is_superuser = is_superuser
                u_obj.is_active = is_active
                u_obj.set_password(password)
                u_obj.save()
            user_map[username] = u_obj

        # ── 2. Hierarchical Categories (6 Main + 12 Sub-Categories) ────────
        root_categories_spec = [
            ("Fast Food", "Crispy wings, prawn tempura, and loaded golden bites.", "drumstick"),
            ("Pizza", "Artisan wood-fired pizzas crafted with 48-hour fermented dough.", "pizza"),
            ("Burger", "Juicy smashed mutton and crispy chicken burgers on toasted brioche.", "burger"),
            ("Drinks", "Handcrafted mocktails, cold brews, and chilled refreshments.", "cup-soda"),
            ("Desserts", "House-made artisan cakes, warm brownies, and chilled classics.", "cake-slice"),
            ("Rice and Meals", "Royal Old Dhaka kacchi, dum biryanis, chaap, pastas, and platters.", "soup"),
        ]
        sub_categories_spec = [
            # Pizza
            ("Wood-Fired Classics", "Pizza", "Timeless Neapolitan & four-cheese stone-baked pizzas.", "pizza"),
            ("Smoky & Spicy Pizzas", "Pizza", "Char-grilled chicken, tandoori prawn, and fiery peri-peri pies.", "flame"),
            # Burger
            ("Signature Smash Burgers", "Burger", "Flat-top seared spiced mutton patties with melted cheese.", "burger"),
            ("Crispy & Grilled Chicken", "Burger", "Buttermilk fried and flame-grilled chicken brioche burgers.", "drumstick"),
            # Fast Food
            ("Wings & Appetizers", "Fast Food", "Naga fire wings, honey garlic wings, tenders, and crispy tempura.", "flame"),
            ("Loaded Fries & Bites", "Fast Food", "Cajun fries, peri-peri loaded fries, and molten mozzarella sticks.", "utensils"),
            # Rice and Meals
            ("Royal Biryani & Kacchi", "Rice and Meals", "Slow-sealed saffron basmati kacchi and dum biryanis.", "cooking-pot"),
            ("Platters & Pastas", "Rice and Meals", "Smoky chicken chaap, grilled salmon, creamy pasta, and curries.", "chef-hat"),
            # Drinks
            ("Mocktails & Coolers", "Drinks", "Freshly muddled mojitos and tropical sparkling coolers.", "cup-soda"),
            ("Iced Coffee & Shakes", "Drinks", "Belgian mocha cold lattes and creamy hand-spun shakes.", "coffee"),
            # Desserts
            ("Artisan Cakes & Brownies", "Desserts", "Freshly baked molten lava cake, cheesecake, and warm brownies.", "cake-slice"),
            ("Chilled Classics", "Desserts", "Silky espresso tiramisu and chilled sweet indulgences.", "ice-cream-bowl"),
        ]

        valid_icons = {choice[0] for choice in Category.ICON_CHOICES}
        categories = {}

        for name, desc, icon in root_categories_spec:
            cat, created = Category.objects.get_or_create(
                name=name,
                defaults={"description": desc, "icon": icon, "parent": None},
            )
            update_fields = []
            if not created:
                if not cat.icon or cat.icon == "utensils" or cat.icon not in valid_icons:
                    cat.icon = icon
                    update_fields.append("icon")
                if cat.parent_id is not None:
                    cat.parent = None
                    update_fields.append("parent")
                if reset_demo and cat.description != desc:
                    cat.description = desc
                    update_fields.append("description")
                if update_fields:
                    cat.save(update_fields=[*update_fields, "updated_at"])
            categories[name] = cat

        for sub_name, parent_name, desc, icon in sub_categories_spec:
            parent_cat = categories[parent_name]
            sub_cat, created = Category.objects.get_or_create(
                name=sub_name,
                defaults={"description": desc, "icon": icon, "parent": parent_cat},
            )
            if not created:
                changed = []
                if sub_cat.parent_id != parent_cat.id:
                    sub_cat.parent = parent_cat
                    changed.append("parent")
                if sub_cat.icon != icon:
                    sub_cat.icon = icon
                    changed.append("icon")
                if changed:
                    sub_cat.save(update_fields=[*changed, "updated_at"])
            categories[sub_name] = sub_cat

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

        # ── 3. 34 Signature Menu Items with Realistic Dhaka BDT (৳) Prices ──
        # Tuple: (name, category_name, bdt_price, is_available, is_featured, prep_mins, stock_qty, desc)
        foods_spec = [
            # Pizza -> Wood-Fired Classics
            (
                "Margherita Classica Pizza",
                "Wood-Fired Classics",
                "680.00",
                True,
                True,
                18,
                None,
                "<p>Hand-stretched 48-hour fermented Neapolitan dough baked in a blazing wood-fired oven until blistered and crisp. Topped with crushed <strong>San Marzano tomatoes</strong>, creamy buffalo mozzarella pools, hand-torn sweet basil leaves, and a finishing drizzle of cold-pressed extra-virgin olive oil.</p>",
            ),
            (
                "Four Cheese & Herb Alfredo Pizza",
                "Wood-Fired Classics",
                "790.00",
                True,
                False,
                18,
                None,
                "<p>A velvety roasted-garlic <strong>alfredo cream base</strong> topped with an indulgent quartet of mozzarella, aged sharp cheddar, nutty parmesan, and creamy provolone. Baked until golden and fragrant with slow-roasted garlic cloves and fresh thyme leaves.</p>",
            ),
            # Pizza -> Smoky & Spicy Pizzas
            (
                "Tandoori Prawn Wood-Fired Pizza",
                "Smoky & Spicy Pizzas",
                "980.00",
                True,
                False,
                20,
                None,
                "<p>Our Bashundhara signature stone-baked crust topped with <strong>char-grilled tandoori king prawns</strong>, bubbling fresh mozzarella, smoky red and yellow bell peppers, crisp red onion rings, and a finishing drizzle of roasted herb-garlic crema.</p>",
            ),
            (
                "BBQ Smoked Chicken Pizza",
                "Smoky & Spicy Pizzas",
                "850.00",
                True,
                True,
                20,
                None,
                "<p>Wood-fired artisan crust brushed with hickory-smoked barbecue sauce and layered with <strong>char-grilled smoky chicken strips</strong>, sweet caramelized red onion rings, and golden melted mozzarella. Finished fresh out of the oven with chopped garden cilantro and a light sweet-chili glaze.</p>",
            ),
            (
                "Chicken Tikka Tandoori Pizza",
                "Smoky & Spicy Pizzas",
                "890.00",
                True,
                False,
                20,
                None,
                "<p>A bold fusion of crisp stone-baked crust and classic clay-oven spices featuring <strong>marinated tandoori chicken cubes</strong>, charred red and yellow bell peppers, and thinly sliced red onions over rich spiced tomato sauce. Crowned with bubbling mozzarella and a cooling mint-herb yogurt drizzle.</p>",
            ),
            (
                "Spicy Peri-Peri Chicken Pizza",
                "Smoky & Spicy Pizzas",
                "840.00",
                True,
                False,
                19,
                None,
                "<p>Fiery flame-grilled <strong>peri-peri chicken strips</strong> layered over seasoned tomato sauce, melted mozzarella, sliced green jalapeños, and sweet golden corn kernels. Balanced with fresh cilantro and a crisp, airy golden crust for spice lovers.</p>",
            ),
            # Burger -> Signature Smash Burgers
            (
                "Double Smash Mutton Burger",
                "Signature Smash Burgers",
                "580.00",
                True,
                True,
                14,
                None,
                "<p>Two lacy-edged, flat-top seared <strong>spiced mutton smash patties</strong> layered with double melted aged cheddar, slow-caramelized sweet onions, crisp leaf lettuce, and tangy house dill pickles. Served inside a warm butter-toasted sesame brioche bun with our signature smoky bistro sauce.</p>",
            ),
            (
                "Spicy Mutton Cheese Melt",
                "Signature Smash Burgers",
                "620.00",
                True,
                False,
                16,
                None,
                "<p>A thick, juicy <strong>herb-and-spice minced mutton patty</strong> seared to perfection and draped in double melted Monterey Jack cheese. Finished with caramelized grilled onions and smoky chipotle mayo on a toasted artisanal brioche bun.</p>",
            ),
            (
                "Black Truffle Mutton Burger",
                "Signature Smash Burgers",
                "790.00",
                False,
                False,
                20,
                None,
                "<p>Limited seasonal fine-dining creation crafted with a thick <strong>gourmet seared mutton patty</strong>, melted Alpine gruyere cheese, and glossy black truffle aioli. Topped with braised shallots and peppery baby arugula on a dark toasted brioche bun.</p>",
            ),
            # Burger -> Crispy & Grilled Chicken
            (
                "Crispy Nashville Chicken Burger",
                "Crispy & Grilled Chicken",
                "490.00",
                True,
                False,
                15,
                None,
                "<p>Double-dredged buttermilk fried chicken breast fried to a shattering golden crunch and brushed with <strong>spiced Nashville cayenne glaze</strong>. Balanced with cool, creamy house coleslaw and thick crinkle-cut dill pickles inside a pillowy toasted brioche bun.</p>",
            ),
            (
                "Smoky BBQ Grilled Chicken Burger",
                "Crispy & Grilled Chicken",
                "520.00",
                True,
                False,
                15,
                None,
                "<p>Tender marinated chicken breast fillet char-grilled over open flame and glazed in <strong>rich smoky hickory BBQ sauce</strong>. Stacked with melted cheddar cheese, crispy onion rings, and crisp green lettuce on a toasted brioche bun.</p>",
            ),
            # Fast Food -> Wings & Appetizers
            (
                "Naga Fire Chicken Wings",
                "Wings & Appetizers",
                "450.00",
                True,
                True,
                15,
                None,
                "<p>Dhaka's favorite fiery appetizer—eight double-fried crispy chicken wings tossed in a glossy <strong>Sylheti Naga chili and smoky garlic reduction</strong>. Finished with toasted sesame seeds, sliced red chilies, and served with a cool house garlic ranch dip.</p>",
            ),
            (
                "Crispy Golden Prawn Tempura",
                "Wings & Appetizers",
                "540.00",
                True,
                True,
                14,
                None,
                "<p>Six jumbo tiger prawns dipped in an airy, ice-cold tempura batter and flash-fried until feather-light and shatteringly crisp. Served hot with fresh lemon wedges and house-made <strong>sweet chili garlic dipping sauce</strong>.</p>",
            ),
            (
                "Honey Garlic Chicken Wings",
                "Wings & Appetizers",
                "440.00",
                True,
                False,
                16,
                None,
                "<p>Eight crispy double-fried jumbo chicken wings tossed in our glossy <strong>roasted garlic, ginger, and wildflower honey glaze</strong>. Garnished with toasted white and black sesame seeds and crisp sliced scallions for an irresistible sweet-and-savory crunch.</p>",
            ),
            (
                "Golden Chicken Tenders & Dip",
                "Wings & Appetizers",
                "420.00",
                True,
                False,
                12,
                None,
                "<p>Five whole-muscle chicken breast tenders marinated overnight in seasoned buttermilk and fried to a crisp golden crust. Served hot on a rustic board with house-made <strong>tangy honey mustard</strong> and creamy roasted garlic herb dipping sauces.</p>",
            ),
            # Fast Food -> Loaded Fries & Bites
            (
                "Cheesy Garlic Mozzarella Sticks",
                "Loaded Fries & Bites",
                "360.00",
                True,
                False,
                10,
                None,
                "<p>Six generous mozzarella batons coated in crispy <strong>Italian herb-and-parmesan breadcrumbs</strong> and fried until bubbling and molten inside. Paired with a warm ramekin of slow-simmered basil marinara sauce for dipping.</p>",
            ),
            (
                "Crispy Cajun Fries Basket",
                "Loaded Fries & Bites",
                "250.00",
                True,
                False,
                8,
                None,
                "<p>Hand-cut russet potatoes double-cooked for maximum crunch and tossed immediately in bold <strong>smoked paprika Cajun seasoning</strong> and sea salt. Served in a parchment-lined basket alongside a chilled roasted-garlic chive dip.</p>",
            ),
            (
                "Peri-Peri Loaded Chicken Fries",
                "Loaded Fries & Bites",
                "390.00",
                True,
                False,
                12,
                None,
                "<p>Crispy golden seasoned fries piled high and crowned with <strong>crunchy peri-peri popcorn chicken</strong>, rich warm aged-cheddar cheese sauce, and pickled jalapeño slices. Finished with smoky spice dust and fresh scallions—ideal for sharing.</p>",
            ),
            # Rice and Meals -> Royal Biryani & Kacchi
            (
                "Old Dhaka Mutton Kacchi Biryani",
                "Royal Biryani & Kacchi",
                "690.00",
                True,
                True,
                25,
                None,
                "<p>Authentic Puran Dhaka royal recipe—succulent <strong>yogurt-and-saffron marinated bone-in mutton</strong> slow-cooked under sealed dough dum with aromatic chinigura & basmati rice, golden caramelized potatoes, pure ghee, crisp beresta, and a spiced boiled egg. Served with chilled cucumber raita.</p>",
            ),
            (
                "Spiced Mutton Biryani Bowl",
                "Royal Biryani & Kacchi",
                "620.00",
                True,
                False,
                22,
                None,
                "<p>Long-grain saffron basmati rice layered with <strong>slow-braised tender mutton</strong> infused with cardamom, star anise, and caramelized shallots. Topped with crispy golden fried onions, fresh mint, and served alongside cooling cucumber raita.</p>",
            ),
            (
                "Hyderabadi Chicken Dum Biryani",
                "Royal Biryani & Kacchi",
                "520.00",
                True,
                False,
                22,
                None,
                "<p>Traditional slow-sealed <em>dum</em> cooked saffron basmati rice steamed over <strong>yogurt-and-spice marinated chicken</strong>, fragrant mint, and roasted cashews. Accompanied by chilled spiced cucumber raita for an authentic royal feast.</p>",
            ),
            # Rice and Meals -> Platters & Pastas
            (
                "Smoky Chicken Chaap & Butter Naan",
                "Platters & Pastas",
                "540.00",
                True,
                True,
                18,
                None,
                "<p>Char-grilled Dhaka Mughlai-style <strong>spiced chicken leg quarter</strong> slow-basted in toasted mustard, cashew, and aromatic garam masala gravy. Served sizzling alongside blistered brushed-butter garlic naan, crisp red onion rings, and fresh green mint chutney.</p>",
            ),
            (
                "Creamy Alfredo Chicken Pasta",
                "Platters & Pastas",
                "580.00",
                True,
                False,
                16,
                None,
                "<p>Al dente fettuccine tossed in a rich, velvety <strong>roasted garlic parmesan cream sauce</strong> and topped with sliced herb-grilled chicken breast, sautéed button mushrooms, cracked black pepper, and fresh Italian parsley.</p>",
            ),
            (
                "Herb Grilled Salmon Rice Bowl",
                "Platters & Pastas",
                "950.00",
                True,
                False,
                22,
                None,
                "<p>Pan-seared Norwegian salmon fillet with a crisp golden skin, glazed in <strong>lemon-dill herb butter</strong> and served over steaming fragrant jasmine herb rice. Paired with charred tenderstem broccolini and fresh lemon wedges for a balanced, wholesome entrée.</p>",
            ),
            (
                "Teriyaki Glazed Chicken Platter",
                "Platters & Pastas",
                "640.00",
                True,
                False,
                18,
                None,
                "<p>Succulent char-grilled boneless chicken thighs basted in house-brewed <strong>sweet soy-ginger teriyaki reduction</strong> and toasted sesame seeds. Plated with fluffy steamed rice and crisp wok-seared sesame seasonal greens.</p>",
            ),
            (
                "Mutton Rogan Josh & Garlic Naan Platter",
                "Platters & Pastas",
                "780.00",
                True,
                False,
                24,
                None,
                "<p>Rich Kashmiri-inspired curry featuring <strong>fork-tender mutton simmered slowly</strong> in toasted fennel, Kashmiri chili, and aromatic whole spices. Served complete with blistered buttered garlic naan bread and fragrant cumin jeera rice.</p>",
            ),
            # Drinks -> Mocktails & Coolers
            (
                "Mango Passionfruit Sparkler",
                "Mocktails & Coolers",
                "260.00",
                True,
                True,
                5,
                None,
                "<p>A bright, tropical refresher blending velvety <strong>Alfonso mango puree</strong> and tangy passionfruit nectar over crystal-clear ice. Topped with chilled sparkling soda, a fresh lime wheel, and bruised garden mint leaves.</p>",
            ),
            (
                "Classic Mint Mojito Cooler",
                "Mocktails & Coolers",
                "220.00",
                True,
                False,
                5,
                None,
                "<p>Freshly muddled garden spearmint leaves, zesty hand-pressed lime juice, and pure raw cane syrup poured over crushed ice. Finished with crisp sparkling soda for an ultra-refreshing palate cleanser.</p>",
            ),
            # Drinks -> Iced Coffee & Shakes (Selective Fixed Batch Stock)
            (
                "Iced Belgian Mocha Latte",
                "Iced Coffee & Shakes",
                "290.00",
                True,
                False,
                5,
                18,
                "<p>Double-shot freshly pulled dark-roast espresso swirled into <strong>rich Belgian dark chocolate ganache</strong> and chilled creamy milk over ice. Lightly dusted with Dutch cocoa for a smooth, energizing café treat.</p>",
            ),
            (
                "Strawberry Cream Milkshake",
                "Iced Coffee & Shakes",
                "320.00",
                True,
                False,
                6,
                14,
                "<p>Thick, creamy Madagascar vanilla bean ice cream hand-spun with <strong>sweet macerated ripe strawberries</strong> and chilled milk. Crowned with a cloud of whipped cream, berry drizzle, and a fresh strawberry.</p>",
            ),
            # Desserts -> Artisan Cakes & Brownies (Selective Fixed Stock incl. Low Stock)
            (
                "Warm Molten Chocolate Lava Cake",
                "Artisan Cakes & Brownies",
                "380.00",
                True,
                True,
                14,
                15,
                "<p>Baked-to-order <strong>70% dark Belgian chocolate cake</strong> with a delicate crisp exterior that opens to reveal a warm, flowing fudge ganache center. Served alongside a velvety scoop of Madagascar vanilla bean ice cream and powdered sugar dusting.</p>",
            ),
            (
                "Basque Burnt Cheesecake",
                "Artisan Cakes & Brownies",
                "420.00",
                True,
                False,
                10,
                3,
                "<p>Authentic San Sebastián-style crustless cheesecake baked at high heat for a <strong>deeply caramelized mahogany top</strong> and an impossibly creamy, custard-like center. Paired with tart house-simmered wild berry compote.</p>",
            ),
            (
                "Salted Caramel Brownie Sundae",
                "Artisan Cakes & Brownies",
                "360.00",
                True,
                False,
                12,
                10,
                "<p>Warm, intensely fudgy double-chocolate walnut brownie crowned with a melting scoop of <strong>Madagascar vanilla ice cream</strong>. Finished with ribbons of house-cooked sea-salt caramel sauce and toasted nut crumble.</p>",
            ),
            # Desserts -> Chilled Classics (Low Stock Showcase)
            (
                "Classic Espresso Tiramisu",
                "Chilled Classics",
                "440.00",
                True,
                False,
                10,
                2,
                "<p>Delicate Italian savoiardi ladyfingers soaked in freshly brewed dark espresso and layered with <strong>silky whipped mascarpone zabaglione cream</strong>. Chilled to perfection and generously dusted with bitter-sweet Dutch cocoa powder.</p>",
            ),
        ]

        food_objs = {}
        for name, cat_name, price, available, featured, prep, stock_qty, desc in foods_spec:
            target_cat = categories[cat_name]
            food, f_created = FoodItem.objects.get_or_create(
                name=name,
                defaults={
                    "category": target_cat,
                    "price": Decimal(price),
                    "is_available": available,
                    "is_featured": featured,
                    "preparation_time": prep,
                    "stock_quantity": stock_qty,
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
                if food.category_id != target_cat.id:
                    food.category = target_cat
                    fields_to_update.append("category")
                if reset_demo:
                    food.price = Decimal(price)
                    food.is_available = available
                    food.preparation_time = prep
                    food.stock_quantity = stock_qty
                    fields_to_update.extend(
                        ["price", "is_available", "preparation_time", "stock_quantity"]
                    )
                elif stock_qty is not None and food.stock_quantity is None:
                    food.stock_quantity = stock_qty
                    fields_to_update.append("stock_quantity")
                if fields_to_update:
                    food.save(update_fields=list(dict.fromkeys(fields_to_update)))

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
                food.image.delete(save=True)

            food_objs[name] = food

        # ── 4. Reusable Global Add-on Library (BDT ৳ Prices) ───────────────
        root_addons_spec = {
            "Pizza": [
                ("Extra Mozzarella Cheese", "90.00"),
                ("Garlic Herb Dip", "60.00"),
                ("Jalapeño Slices", "50.00"),
                ("Naga Chili Drizzle", "50.00"),
            ],
            "Burger": [
                ("Extra Cheddar Slice", "80.00"),
                ("Crispy Onion Rings", "120.00"),
                ("Smoky Chipotle Dip", "60.00"),
            ],
            "Fast Food": [
                ("Garlic Mayo Dip", "50.00"),
                ("Cheese Sauce", "80.00"),
                ("Extra Crispy Fries", "150.00"),
                ("Naga Chili Dip", "50.00"),
            ],
            "Rice and Meals": [
                ("Cucumber Mint Raita", "60.00"),
                ("Spiced Borhani Glass", "110.00"),
                ("Buttered Garlic Naan", "110.00"),
                ("Extra Saffron Rice", "140.00"),
            ],
            "Drinks": [
                ("Extra Mint & Lime", "40.00"),
                ("Whipped Cream Topping", "50.00"),
            ],
            "Desserts": [
                ("Vanilla Bean Ice Cream Scoop", "110.00"),
                ("Warm Caramel Drizzle", "50.00"),
            ],
        }
        addon_objs = {}
        for food in food_objs.values():
            root_name = food.category.parent.name if food.category.parent else food.category.name
            category_addons = []
            for addon_name, addon_price in root_addons_spec.get(root_name, []):
                addon_obj, a_created = FoodAddOn.objects.get_or_create(
                    name=addon_name,
                    defaults={"price": Decimal(addon_price), "is_available": True},
                )
                if not a_created and reset_demo and addon_obj.price != Decimal(addon_price):
                    addon_obj.price = Decimal(addon_price)
                    addon_obj.save(update_fields=["price", "updated_at"])
                addon_objs[addon_name] = addon_obj
                category_addons.append(addon_obj)
            if category_addons:
                food.addons.add(*category_addons)

        # Add 1 paused seasonal add-on so /admin/foods Add-on Library showcases Active & Paused states
        paused_addon, pa_created = FoodAddOn.objects.get_or_create(
            name="Seasonal Truffle Herb Dip",
            defaults={"price": Decimal("90.00"), "is_available": False},
        )
        if not pa_created and reset_demo:
            paused_addon.price = Decimal("90.00")
            paused_addon.is_available = False
            paused_addon.save(update_fields=["price", "is_available", "updated_at"])
        addon_objs["Seasonal Truffle Herb Dip"] = paused_addon
        for target_dish in ("Double Smash Mutton Burger", "Crispy Cajun Fries Basket"):
            if target_dish in food_objs:
                food_objs[target_dish].addons.add(paused_addon)

        # ── 4b. Realistic Dish Variations (Size / Portion / Combo Options) ─
        def _round10(amount: Decimal) -> Decimal:
            return (amount / Decimal("10")).quantize(Decimal("1")) * Decimal("10")

        biryani_names = {
            "Old Dhaka Mutton Kacchi Biryani",
            "Spiced Mutton Biryani Bowl",
            "Hyderabadi Chicken Dum Biryani",
        }
        starter_piece_names = {
            "Naga Fire Chicken Wings",
            "Honey Garlic Chicken Wings",
            "Crispy Golden Prawn Tempura",
            "Golden Chicken Tenders & Dip",
            "Cheesy Garlic Mozzarella Sticks",
        }
        default_variation_by_food: dict[int, FoodVariation] = {}
        variations_by_food: dict[int, dict[str, FoodVariation]] = {}
        for f_name, food in food_objs.items():
            root_name = food.category.parent.name if food.category.parent else food.category.name
            base = food.price
            var_specs: list[tuple[str, Decimal, bool, int]] = []
            if root_name == "Pizza":
                reg_price = max(Decimal("390.00"), _round10(base - Decimal("240.00")))
                lg_price = _round10(base + Decimal("360.00"))
                var_specs = [
                    ('Regular (8")', reg_price, False, 0),
                    ('Medium (10")', base, True, 1),
                    ('Large (12")', lg_price, False, 2),
                ]
            elif f_name in biryani_names:
                var_specs = [
                    ("Half (1:1)", base, True, 0),
                    ("Full (1:2)", _round10(base * Decimal("1.85")), False, 1),
                    ("Family Platter (1:4)", _round10(base * Decimal("3.45")), False, 2),
                ]
            elif root_name == "Burger":
                var_specs = [
                    ("Regular Burger", base, True, 0),
                    ("Meal Combo (Fries & Drink)", _round10(base + Decimal("220.00")), False, 1),
                ]
            elif f_name in starter_piece_names:
                var_specs = [
                    ("Regular (6 pcs)", base, True, 0),
                    ("Sharing Platter (12 pcs)", _round10(base * Decimal("1.80")), False, 1),
                ]
            elif root_name == "Drinks":
                var_specs = [
                    ("Regular (300ml)", base, True, 0),
                    ("Large (500ml)", _round10(base + Decimal("110.00")), False, 1),
                ]

            if reset_demo and var_specs:
                food.variations.exclude(name__in=[s[0] for s in var_specs]).delete()

            for v_name, v_price, v_default, v_order in var_specs:
                v_obj, v_created = FoodVariation.objects.get_or_create(
                    food_item=food,
                    name=v_name,
                    defaults={
                        "price": v_price.quantize(Decimal("0.01")),
                        "is_default": v_default,
                        "is_available": True,
                        "display_order": v_order,
                    },
                )
                if not v_created and reset_demo:
                    v_obj.price = v_price.quantize(Decimal("0.01"))
                    v_obj.is_default = v_default
                    v_obj.is_available = True
                    v_obj.display_order = v_order
                    v_obj.save(
                        update_fields=["price", "is_default", "is_available", "display_order", "updated_at"]
                    )
                variations_by_food.setdefault(food.id, {})[v_obj.name] = v_obj
                if v_obj.is_default:
                    default_variation_by_food[food.id] = v_obj

        # ── 4c. Hybrid Dish & Variation Promotional Discounts ──────────────
        # Demonstrates all real-world enterprise cases:
        # 1) Combined Hybrid: dish % inherited on Regular/Medium + custom sale override on Large
        # 2) Active timed campaigns with discount_starts_at / discount_ends_at
        # 3) Evergreen dish-level % offer across all variations
        # 4) Fixed-amount low-stock clearance offer on artisan dessert
        # 5) Variation-only sale_price upsell overrides (dish discount = NONE)
        # 6) Expired historical campaign (hidden from public ?on_sale=true, visible in Admin)
        now = timezone.now()
        dish_discounts_spec = {
            # (discount_type, discount_value, starts_at, ends_at)
            "BBQ Smoked Chicken Pizza": (
                FoodItem.DiscountType.PERCENTAGE,
                Decimal("15.00"),
                None,
                None,
            ),
            "Crispy Nashville Chicken Burger": (
                FoodItem.DiscountType.PERCENTAGE,
                Decimal("20.00"),
                now - timedelta(days=2),
                now + timedelta(days=14),
            ),
            "Mango Passionfruit Sparkler": (
                FoodItem.DiscountType.PERCENTAGE,
                Decimal("15.00"),
                None,
                None,
            ),
            "Basque Burnt Cheesecake": (
                FoodItem.DiscountType.FIXED,
                Decimal("70.00"),
                now - timedelta(days=1),
                now + timedelta(days=7),
            ),
            # Auto-expired past campaign for Admin testing (excluded from public ?on_sale=true)
            "Spiced Mutton Biryani Bowl": (
                FoodItem.DiscountType.FIXED,
                Decimal("50.00"),
                now - timedelta(days=20),
                now - timedelta(days=5),
            ),
        }
        variation_sale_spec = {
            # Combined hybrid override on top of BBQ Pizza's 15% dish offer (no double-stacking)
            ("BBQ Smoked Chicken Pizza", 'Large (12")'): Decimal("950.00"),
            # Variation-only upsell deals
            ("Old Dhaka Mutton Kacchi Biryani", "Full (1:2)"): Decimal("1120.00"),
            ("Old Dhaka Mutton Kacchi Biryani", "Family Platter (1:4)"): Decimal("1990.00"),
            ("Naga Fire Chicken Wings", "Sharing Platter (12 pcs)"): Decimal("690.00"),
            ("Tandoori Prawn Wood-Fired Pizza", 'Large (12")'): Decimal("1140.00"),
        }
        any_seeded_discounts = (
            FoodItem.objects.exclude(discount_type=FoodItem.DiscountType.NONE).exists()
            or FoodVariation.objects.filter(sale_price__isnull=False).exists()
        )
        if reset_demo or not any_seeded_discounts:
            if reset_demo:
                FoodItem.objects.exclude(name__in=dish_discounts_spec.keys()).update(
                    discount_type=FoodItem.DiscountType.NONE,
                    discount_value=Decimal("0.00"),
                    discount_starts_at=None,
                    discount_ends_at=None,
                )
                FoodVariation.objects.update(sale_price=None)

            for d_name, (d_type, d_val, d_start, d_end) in dish_discounts_spec.items():
                food = food_objs.get(d_name)
                if food is not None:
                    food.discount_type = d_type
                    food.discount_value = d_val
                    food.discount_starts_at = d_start
                    food.discount_ends_at = d_end
                    food.save(
                        update_fields=[
                            "discount_type",
                            "discount_value",
                            "discount_starts_at",
                            "discount_ends_at",
                            "updated_at",
                        ]
                    )

            for (d_name, v_name), sale_amt in variation_sale_spec.items():
                food = food_objs.get(d_name)
                if food is not None:
                    FoodVariation.objects.filter(
                        food_item=food,
                        name=v_name,
                        price__gt=sale_amt,
                    ).update(sale_price=sale_amt)
                    v_cached = variations_by_food.get(food.id, {}).get(v_name)
                    if v_cached is not None and v_cached.price > sale_amt:
                        v_cached.sale_price = sale_amt

        # ── 5. Dining Floor Tables (16 Tables across 4 Zones) ──────────────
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
        for t_num, cap, tbl_status, loc in tables_spec:
            tbl, t_created = RestaurantTable.objects.get_or_create(
                table_number=t_num,
                defaults={"seating_capacity": cap, "status": tbl_status, "location": loc},
            )
            if not t_created and reset_demo:
                tbl.status = tbl_status
                tbl.save(update_fields=["status", "updated_at"])
            table_objs[t_num] = tbl

        # ── 6. Dhaka Bangladesh RestaurantSettings & Promo Coupons ─────────
        cfg = RestaurantSettings.load()
        if reset_demo or not cfg.bin_number:
            cfg.restaurant_name = "Saffron Lounge"
            cfg.tagline = "Artisan Kitchen & Fine Dining · Bashundhara R/A"
            cfg.phone = DHAKA_PHONE
            cfg.email = "hello@saffronlounge.com"
            cfg.address = DHAKA_ADDRESS
            cfg.currency_code = "BDT"
            cfg.currency_symbol = "৳"
            cfg.auto_exchange_rate = True
            cfg.currency_exchange_rate = Decimal("1.000000")
            cfg.bin_number = "004829105-0102"
            cfg.vat_percentage = Decimal("5.00")
            cfg.service_charge_percentage = Decimal("5.00")
            cfg.delivery_fee = Decimal("80.00")
            cfg.free_delivery_threshold = Decimal("1500.00")
            cfg.receipt_footer = (
                "Thank you for dining at Saffron Lounge, Rupayan Shopping Square!"
            )
            cfg.save()

        if reset_demo:
            Coupon.objects.filter(code="SAVE5").delete()

        sample_coupons = [
            (
                "WELCOME10",
                "10% off welcome discount on orders of ৳600 or more",
                Coupon.DiscountType.PERCENTAGE,
                Decimal("10.00"),
                Decimal("600.00"),
                Decimal("300.00"),
                None,
                24,
            ),
            (
                "FEAST15",
                "15% off family dining & platters above ৳1,500",
                Coupon.DiscountType.PERCENTAGE,
                Decimal("15.00"),
                Decimal("1500.00"),
                Decimal("500.00"),
                100,
                14,
            ),
            (
                "SAVE150",
                "Flat ৳150 instant discount on orders above ৳900",
                Coupon.DiscountType.FIXED,
                Decimal("150.00"),
                Decimal("900.00"),
                None,
                50,
                9,
            ),
            (
                "BASHUNDHARA20",
                "20% neighborhood special for Bashundhara R/A guests (min ৳1,200)",
                Coupon.DiscountType.PERCENTAGE,
                Decimal("20.00"),
                Decimal("1200.00"),
                Decimal("450.00"),
                80,
                18,
            ),
            (
                "WEEKEND12",
                "12% weekend treat on orders above ৳800 (scheduled campaign)",
                Coupon.DiscountType.PERCENTAGE,
                Decimal("12.00"),
                Decimal("800.00"),
                Decimal("350.00"),
                120,
                11,
                True,
                now + timedelta(days=21),
                now - timedelta(days=3),
            ),
            (
                "WINTER25",
                "25% seasonal festival offer (expired campaign)",
                Coupon.DiscountType.PERCENTAGE,
                Decimal("25.00"),
                Decimal("1000.00"),
                Decimal("400.00"),
                50,
                42,
                False,
                now - timedelta(days=5),
                now - timedelta(days=35),
            ),
        ]
        coupon_objs = {}
        for c_row in sample_coupons:
            code, desc, dtype, dval, min_amt, max_amt, limit, used = c_row[:8]
            is_active = c_row[8] if len(c_row) > 8 else True
            valid_until = c_row[9] if len(c_row) > 9 else None
            valid_from = c_row[10] if len(c_row) > 10 else None
            c_obj, c_created = Coupon.objects.get_or_create(
                code=code,
                defaults={
                    "description": desc,
                    "discount_type": dtype,
                    "discount_value": dval,
                    "min_order_amount": min_amt,
                    "max_discount_amount": max_amt,
                    "usage_limit": limit,
                    "used_count": used,
                    "is_active": is_active,
                    "valid_from": valid_from,
                    "valid_until": valid_until,
                },
            )
            if not c_created and reset_demo:
                c_obj.description = desc
                c_obj.discount_type = dtype
                c_obj.discount_value = dval
                c_obj.min_order_amount = min_amt
                c_obj.max_discount_amount = max_amt
                c_obj.usage_limit = limit
                c_obj.used_count = used
                c_obj.is_active = is_active
                c_obj.valid_from = valid_from
                c_obj.valid_until = valid_until
                c_obj.save()
            coupon_objs[code] = c_obj

        # ── 7. 46 Realistic Orders (30-Day Revenue Trend + Active 3-Column KDS) ─
        if reset_demo:
            Order.objects.all().delete()

        if not Order.objects.exists():
            now = timezone.now()
            vat_pct = Decimal("5.00")
            sc_pct = Decimal("5.00")
            deliv_fee_cfg = Decimal("80.00")
            free_deliv_threshold = Decimal("1500.00")

            # Format:
            # (username, table_key, order_type, status, pay_method, pay_status,
            #  delta, coupon_code, notes, [(food_name, qty, [addon_names], opt_variation_name), ...])
            historical_30d_orders = [
                ("chloe", "T-02", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CARD, Payment.PaymentStatus.PAID, timedelta(days=29, hours=4), "WELCOME10", "", [("Old Dhaka Mutton Kacchi Biryani", 1, ["Spiced Borhani Glass"], "Full (1:2)"), ("Classic Mint Mojito Cooler", 2, [])]),
                ("lucas", None, Order.OrderType.DELIVERY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.BKASH, Payment.PaymentStatus.PAID, timedelta(days=28, hours=2), "", "", [("BBQ Smoked Chicken Pizza", 1, ["Extra Mozzarella Cheese"], 'Large (12")'), ("Naga Fire Chicken Wings", 1, ["Garlic Mayo Dip"], "Sharing Platter (12 pcs)")]),
                ("mia", None, Order.OrderType.TAKEAWAY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CASH, Payment.PaymentStatus.PAID, timedelta(days=27, hours=6), "", "", [("Double Smash Mutton Burger", 2, ["Extra Cheddar Slice"], "Meal Combo (Fries & Drink)"), ("Mango Passionfruit Sparkler", 2, [], "Large (500ml)")]),
                ("ethan", "T-06", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.STRIPE, Payment.PaymentStatus.PAID, timedelta(days=25, hours=3), "FEAST15", "", [("Smoky Chicken Chaap & Butter Naan", 2, ["Buttered Garlic Naan"]), ("Crispy Golden Prawn Tempura", 1, [], "Sharing Platter (12 pcs)"), ("Warm Molten Chocolate Lava Cake", 2, [])]),
                ("oliver", None, Order.OrderType.DELIVERY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.BKASH, Payment.PaymentStatus.PAID, timedelta(days=24, hours=5), "SAVE150", "", [("Chicken Tikka Tandoori Pizza", 2, ["Garlic Herb Dip"]), ("Iced Belgian Mocha Latte", 2, [], "Large (500ml)")]),
                ("sophia", "T-08", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CARD, Payment.PaymentStatus.PAID, timedelta(days=23, hours=1), "", "", [("Herb Grilled Salmon Rice Bowl", 1, []), ("Creamy Alfredo Chicken Pasta", 1, []), ("Basque Burnt Cheesecake", 1, [])]),
                ("customer", None, Order.OrderType.TAKEAWAY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.MOBILE_BANKING, Payment.PaymentStatus.PAID, timedelta(days=21, hours=4), "", "", [("Spiced Mutton Biryani Bowl", 2, ["Cucumber Mint Raita"]), ("Crispy Golden Prawn Tempura", 1, [])]),
                ("sarah", "T-04", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.STRIPE, Payment.PaymentStatus.PAID, timedelta(days=20, hours=2), "WEEKEND12", "", [("Tandoori Prawn Wood-Fired Pizza", 1, ["Extra Mozzarella Cheese"], 'Large (12")'), ("Classic Mint Mojito Cooler", 2, []), ("Classic Espresso Tiramisu", 2, [])]),
                ("chloe", None, Order.OrderType.DELIVERY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.BKASH, Payment.PaymentStatus.PAID, timedelta(days=19, hours=6), "", "", [("Old Dhaka Mutton Kacchi Biryani", 1, ["Spiced Borhani Glass"]), ("Naga Fire Chicken Wings", 1, [])]),
                ("noah", "T-01", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CASH, Payment.PaymentStatus.PAID, timedelta(days=18, hours=3), "", "", [("Black Truffle Mutton Burger", 2, ["Extra Cheddar Slice"]), ("Peri-Peri Loaded Chicken Fries", 1, [])]),
                ("emma", None, Order.OrderType.DELIVERY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.BKASH, Payment.PaymentStatus.PAID, timedelta(days=16, hours=5), "BASHUNDHARA20", "", [("BBQ Smoked Chicken Pizza", 2, ["Extra Mozzarella Cheese"]), ("Warm Molten Chocolate Lava Cake", 1, [])]),
                ("lucas", "T-11", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CARD, Payment.PaymentStatus.PAID, timedelta(days=15, hours=2), "", "", [("Smoky Chicken Chaap & Butter Naan", 2, ["Buttered Garlic Naan"]), ("Mango Passionfruit Sparkler", 2, [])]),
                ("mia", None, Order.OrderType.TAKEAWAY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CASH, Payment.PaymentStatus.PAID, timedelta(days=14, hours=4), "", "", [("Creamy Alfredo Chicken Pasta", 2, []), ("Iced Belgian Mocha Latte", 2, [])]),
                ("james", "T-09", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.STRIPE, Payment.PaymentStatus.PAID, timedelta(days=13, hours=1), "FEAST15", "", [("Old Dhaka Mutton Kacchi Biryani", 1, ["Cucumber Mint Raita", "Spiced Borhani Glass"], "Family Platter (1:4)"), ("Crispy Golden Prawn Tempura", 2, [])]),
                ("ethan", None, Order.OrderType.DELIVERY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.BKASH, Payment.PaymentStatus.PAID, timedelta(days=12, hours=5), "", "", [("Chicken Tikka Tandoori Pizza", 1, [], 'Large (12")'), ("Naga Fire Chicken Wings", 1, ["Garlic Mayo Dip"], "Sharing Platter (12 pcs)")]),
                ("oliver", "T-07", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CASH, Payment.PaymentStatus.PAID, timedelta(days=11, hours=3), "", "", [("Double Smash Mutton Burger", 2, []), ("Classic Mint Mojito Cooler", 2, [])]),
                ("chloe", None, Order.OrderType.DELIVERY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.MOBILE_BANKING, Payment.PaymentStatus.PAID, timedelta(days=10, hours=2), "WELCOME10", "", [("Tandoori Prawn Wood-Fired Pizza", 1, ["Garlic Herb Dip"]), ("Warm Molten Chocolate Lava Cake", 2, [])]),
                ("sophia", "T-12", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CARD, Payment.PaymentStatus.PAID, timedelta(days=9, hours=4), "", "", [("Herb Grilled Salmon Rice Bowl", 2, []), ("Mango Passionfruit Sparkler", 2, [], "Large (500ml)")]),
                ("lucas", None, Order.OrderType.TAKEAWAY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.BKASH, Payment.PaymentStatus.PAID, timedelta(days=8, hours=6), "SAVE150", "", [("Spiced Mutton Biryani Bowl", 2, ["Cucumber Mint Raita"]), ("Smoky Chicken Chaap & Butter Naan", 1, [])]),
                ("mia", "T-14", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.STRIPE, Payment.PaymentStatus.PAID, timedelta(days=7, hours=3), "", "", [("BBQ Smoked Chicken Pizza", 1, ["Extra Mozzarella Cheese"], 'Large (12")'), ("Creamy Alfredo Chicken Pasta", 1, []), ("Basque Burnt Cheesecake", 2, [])]),
                ("ethan", None, Order.OrderType.DELIVERY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CASH, Payment.PaymentStatus.PAID, timedelta(days=7, hours=1), "", "", [("Old Dhaka Mutton Kacchi Biryani", 2, ["Spiced Borhani Glass"]), ("Crispy Golden Prawn Tempura", 1, [])]),
                # Realistic POS Counter Walk-In Guest Orders (Multi-channel POS history)
                ("staff", "T-04", Order.OrderType.DINE_IN, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CASH, Payment.PaymentStatus.PAID, timedelta(days=3, hours=2), "", "[POS Guest: David Brooks | +880 1711-554433] Walk-in lunch counter order", [("BBQ Smoked Chicken Pizza", 1, ["Extra Mozzarella Cheese"], 'Large (12")'), ("Mango Passionfruit Sparkler", 2, [])]),
                ("liam", None, Order.OrderType.TAKEAWAY, Order.OrderStatus.COMPLETED, Payment.PaymentMethod.CARD, Payment.PaymentStatus.PAID, timedelta(days=1, hours=4), "", "[POS Guest: Hannah Scott | +880 1814-229901] Counter takeaway express", [("Crispy Nashville Chicken Burger", 2, ["Crispy Onion Rings"], "Meal Combo (Fries & Drink)"), ("Basque Burnt Cheesecake", 1, [])]),
            ]

            sample_orders = historical_30d_orders + [
                # Day -6 (3 completed)
                (
                    "oliver",
                    None,
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.BKASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=6, hours=3),
                    "WELCOME10",
                    "Family dinner, serve drinks first",
                    [
                        ("Old Dhaka Mutton Kacchi Biryani", 2, ["Spiced Borhani Glass"]),
                        ("Naga Fire Chicken Wings", 1, ["Garlic Mayo Dip"]),
                        ("Warm Molten Chocolate Lava Cake", 1, []),
                    ],
                ),
                (
                    "sarah",
                    None,
                    Order.OrderType.DELIVERY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.STRIPE,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=6, hours=1),
                    "",
                    "Leave at reception desk",
                    [
                        ("Tandoori Prawn Wood-Fired Pizza", 1, ["Extra Mozzarella Cheese"]),
                        ("Mango Passionfruit Sparkler", 2, []),
                    ],
                ),
                (
                    "noah",
                    None,
                    Order.OrderType.TAKEAWAY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=6, minutes=20),
                    "",
                    "",
                    [
                        ("Double Smash Mutton Burger", 2, ["Extra Cheddar Slice"]),
                        ("Crispy Cajun Fries Basket", 2, []),
                    ],
                ),
                # Day -5 (2 completed)
                (
                    "emma",
                    None,
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.CARD,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=5, hours=4),
                    "FEAST15",
                    "Window side table requested",
                    [
                        ("Herb Grilled Salmon Rice Bowl", 2, []),
                        ("Crispy Golden Prawn Tempura", 1, []),
                        ("Classic Espresso Tiramisu", 2, []),
                    ],
                ),
                (
                    "sophia",
                    None,
                    Order.OrderType.DELIVERY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.BKASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=5, hours=2),
                    "",
                    "Less oil please",
                    [
                        ("Smoky Chicken Chaap & Butter Naan", 2, ["Buttered Garlic Naan"]),
                        ("Classic Mint Mojito Cooler", 2, []),
                    ],
                ),
                # Day -4 (3 completed + 1 cancelled)
                (
                    "customer",
                    None,
                    Order.OrderType.TAKEAWAY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.STRIPE,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=4, hours=5),
                    "SAVE150",
                    "",
                    [
                        ("Margherita Classica Pizza", 1, ["Garlic Herb Dip"]),
                        ("BBQ Smoked Chicken Pizza", 1, []),
                        ("Iced Belgian Mocha Latte", 2, []),
                    ],
                ),
                (
                    "james",
                    None,
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.BKASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=4, hours=2),
                    "",
                    "Birthday dessert with candle",
                    [
                        ("Mutton Rogan Josh & Garlic Naan Platter", 2, ["Cucumber Mint Raita"]),
                        ("Basque Burnt Cheesecake", 1, ["Warm Caramel Drizzle"]),
                    ],
                ),
                (
                    "oliver",
                    None,
                    Order.OrderType.DELIVERY,
                    Order.OrderStatus.CANCELLED,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PENDING,
                    timedelta(days=4, hours=1),
                    "",
                    "Customer rescheduled for evening",
                    [("Teriyaki Glazed Chicken Platter", 1, [])],
                ),
                # Day -3 (3 completed)
                (
                    "noah",
                    None,
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=3, hours=4),
                    "BASHUNDHARA20",
                    "Extra crispy wings",
                    [
                        ("Old Dhaka Mutton Kacchi Biryani", 2, ["Spiced Borhani Glass"]),
                        ("Naga Fire Chicken Wings", 1, []),
                        ("Creamy Alfredo Chicken Pasta", 1, []),
                    ],
                ),
                (
                    "sarah",
                    None,
                    Order.OrderType.DELIVERY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.MOBILE_BANKING,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=3, hours=1),
                    "",
                    "",
                    [
                        ("Crispy Nashville Chicken Burger", 2, ["Crispy Onion Rings"]),
                        ("Peri-Peri Loaded Chicken Fries", 1, []),
                        ("Strawberry Cream Milkshake", 2, []),
                    ],
                ),
                # Day -2 (3 completed)
                (
                    "emma",
                    None,
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.STRIPE,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=2, hours=5),
                    "WEEKEND12",
                    "",
                    [
                        ("Chicken Tikka Tandoori Pizza", 1, ["Extra Mozzarella Cheese"]),
                        ("Four Cheese & Herb Alfredo Pizza", 1, []),
                        ("Honey Garlic Chicken Wings", 1, []),
                        ("Salted Caramel Brownie Sundae", 2, []),
                    ],
                ),
                (
                    "customer",
                    None,
                    Order.OrderType.DELIVERY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.BKASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=2, hours=2),
                    "",
                    "Ring bell twice",
                    [
                        ("Hyderabadi Chicken Dum Biryani", 2, ["Cucumber Mint Raita"]),
                        ("Golden Chicken Tenders & Dip", 1, []),
                    ],
                ),
                (
                    "sophia",
                    None,
                    Order.OrderType.TAKEAWAY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=2, minutes=40),
                    "",
                    "",
                    [
                        ("Smoky BBQ Grilled Chicken Burger", 2, ["Smoky Chipotle Dip"]),
                        ("Cheesy Garlic Mozzarella Sticks", 1, []),
                    ],
                ),
                # Day -1 (3 completed + 1 cancelled)
                (
                    "james",
                    None,
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.BKASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=1, hours=6),
                    "FEAST15",
                    "VIP lounge corporate lunch",
                    [
                        ("Old Dhaka Mutton Kacchi Biryani", 3, ["Spiced Borhani Glass"]),
                        ("Smoky Chicken Chaap & Butter Naan", 2, ["Buttered Garlic Naan"]),
                        ("Crispy Golden Prawn Tempura", 2, []),
                        ("Warm Molten Chocolate Lava Cake", 2, ["Vanilla Bean Ice Cream Scoop"]),
                    ],
                ),
                (
                    "customer",
                    None,
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(days=1, hours=2),
                    "",
                    "",
                    [
                        ("Double Smash Mutton Burger", 2, ["Extra Cheddar Slice"]),
                        ("Crispy Cajun Fries Basket", 2, []),
                        ("Iced Belgian Mocha Latte", 2, []),
                    ],
                ),
                (
                    "sarah",
                    None,
                    Order.OrderType.DELIVERY,
                    Order.OrderStatus.CANCELLED,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PENDING,
                    timedelta(days=1, hours=3),
                    "",
                    "Duplicate order cancelled by guest",
                    [("Spicy Peri-Peri Chicken Pizza", 1, [])],
                ),
                # Today — 2 Completed + 4 Active Tickets across ALL 3 KDS Columns!
                (
                    "sophia",
                    None,
                    Order.OrderType.TAKEAWAY,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.BKASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(hours=3),
                    "WELCOME10",
                    "",
                    [
                        ("Tandoori Prawn Wood-Fired Pizza", 1, ["Garlic Herb Dip"]),
                        ("Naga Fire Chicken Wings", 1, []),
                    ],
                ),
                (
                    "customer",
                    None,
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.COMPLETED,
                    Payment.PaymentMethod.STRIPE,
                    Payment.PaymentStatus.PAID,
                    timedelta(hours=1, minutes=45),
                    "",
                    "",
                    [
                        ("Herb Grilled Salmon Rice Bowl", 1, []),
                        ("Creamy Alfredo Chicken Pasta", 1, []),
                        ("Classic Mint Mojito Cooler", 2, []),
                    ],
                ),
                # Today — Active POS Counter Walk-In Ticket (KDS Column 1 - Confirmed)
                (
                    "staff",
                    None,
                    Order.OrderType.TAKEAWAY,
                    Order.OrderStatus.CONFIRMED,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(minutes=6),
                    "",
                    "[POS Guest: Grace Miller | +880 1712-998877] Counter takeaway — extra garlic dip",
                    [
                        ("Old Dhaka Mutton Kacchi Biryani", 1, ["Spiced Borhani Glass"], "Full (1:2)"),
                        ("Naga Fire Chicken Wings", 1, ["Garlic Mayo Dip"], "Sharing Platter (12 pcs)"),
                    ],
                ),
                # KDS Column 1 (New / Queued - Pending)
                (
                    "james",
                    None,
                    Order.OrderType.DELIVERY,
                    Order.OrderStatus.PENDING,
                    Payment.PaymentMethod.BKASH,
                    Payment.PaymentStatus.PENDING,
                    timedelta(minutes=4),
                    "WELCOME10",
                    "Call upon reaching Block-G gate, extra green chilies on the side",
                    [
                        ("Old Dhaka Mutton Kacchi Biryani", 1, ["Spiced Borhani Glass"], "Family Platter (1:4)"),
                        ("Crispy Golden Prawn Tempura", 1, []),
                    ],
                ),
                # KDS Column 1 (New / Queued - Confirmed)
                (
                    "oliver",
                    "T-03",
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.CONFIRMED,
                    Payment.PaymentMethod.CARD,
                    Payment.PaymentStatus.PAID,
                    timedelta(minutes=8),
                    "",
                    "Medium spice on Naga wings, serve pizza piping hot",
                    [
                        ("Tandoori Prawn Wood-Fired Pizza", 1, ["Extra Mozzarella Cheese"]),
                        ("Naga Fire Chicken Wings", 1, ["Garlic Mayo Dip"]),
                        ("Mango Passionfruit Sparkler", 2, []),
                    ],
                ),
                # KDS Column 1 (New / Queued - Pending warning timer 13m)
                (
                    "chloe",
                    None,
                    Order.OrderType.TAKEAWAY,
                    Order.OrderStatus.PENDING,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PENDING,
                    timedelta(minutes=13),
                    "",
                    "No raw onions on burger, pack extra napkins",
                    [
                        ("Black Truffle Mutton Burger", 1, ["Extra Cheddar Slice"]),
                        ("Classic Mint Mojito Cooler", 1, []),
                    ],
                ),
                # KDS Column 2 (Cooking / Preparing)
                (
                    "emma",
                    "T-10",
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.PREPARING,
                    Payment.PaymentMethod.CASH,
                    Payment.PaymentStatus.PENDING,
                    timedelta(minutes=14),
                    "",
                    "Extra butter on garlic naan, less ice in drinks",
                    [
                        ("Smoky Chicken Chaap & Butter Naan", 2, ["Buttered Garlic Naan"]),
                        ("Spiced Mutton Biryani Bowl", 1, ["Cucumber Mint Raita"]),
                        ("Iced Belgian Mocha Latte", 2, []),
                    ],
                ),
                # KDS Column 2 (Cooking / Preparing - Overdue 23m)
                (
                    "lucas",
                    None,
                    Order.OrderType.DELIVERY,
                    Order.OrderStatus.PREPARING,
                    Payment.PaymentMethod.BKASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(minutes=23),
                    "SAVE150",
                    "Seal pizza box tightly, call on arrival",
                    [
                        ("BBQ Smoked Chicken Pizza", 1, ["Extra Mozzarella Cheese"]),
                        ("Crispy Golden Prawn Tempura", 1, []),
                    ],
                ),
                # KDS Column 3 (Ready for Pickup / Serve)
                (
                    "noah",
                    None,
                    Order.OrderType.TAKEAWAY,
                    Order.OrderStatus.READY,
                    Payment.PaymentMethod.BKASH,
                    Payment.PaymentStatus.PAID,
                    timedelta(minutes=18),
                    "",
                    "Pack cutlery, tissue, and extra chili flakes",
                    [
                        ("Double Smash Mutton Burger", 1, ["Extra Cheddar Slice"]),
                        ("Creamy Alfredo Chicken Pasta", 1, []),
                        ("Warm Molten Chocolate Lava Cake", 1, []),
                    ],
                ),
                # KDS Column 3 (Ready for Pickup / Serve - Dine-In)
                (
                    "mia",
                    "T-05",
                    Order.OrderType.DINE_IN,
                    Order.OrderStatus.READY,
                    Payment.PaymentMethod.CARD,
                    Payment.PaymentStatus.PAID,
                    timedelta(minutes=21),
                    "",
                    "Serve dessert 10 minutes after mains",
                    [
                        ("Chicken Tikka Tandoori Pizza", 1, ["Garlic Herb Dip"]),
                        ("Mango Passionfruit Sparkler", 2, []),
                    ],
                ),
            ]

            for (
                u_key,
                tbl_key,
                o_type,
                o_status,
                p_method,
                p_status,
                delta,
                c_code,
                o_notes,
                line_specs,
            ) in sample_orders:
                cust = user_map[u_key]
                tbl = table_objs.get(tbl_key) if tbl_key else None
                ts = now - delta

                prepared_lines = []
                subtotal = Decimal("0.00")
                for line_spec in line_specs:
                    f_name, qty, addon_names = line_spec[:3]
                    req_var_name = line_spec[3] if len(line_spec) > 3 else None
                    f_obj = food_objs[f_name]
                    chosen_var = (
                        variations_by_food.get(f_obj.id, {}).get(req_var_name)
                        if req_var_name
                        else default_variation_by_food.get(f_obj.id)
                    ) or default_variation_by_food.get(f_obj.id)

                    orig_base, eff_base, saved_base, disc_label = f_obj.get_effective_pricing(
                        variation=chosen_var,
                        now=now,
                    )
                    addons_snap = []
                    addons_sum = Decimal("0.00")
                    for a_name in addon_names:
                        a_obj = addon_objs.get(a_name)
                        if a_obj:
                            addons_sum += a_obj.price
                            addons_snap.append(
                                {
                                    "id": a_obj.id,
                                    "name": a_obj.name,
                                    "price": f"{a_obj.price:.2f}",
                                }
                            )
                    orig_unit = (orig_base + addons_sum).quantize(Decimal("0.01"))
                    unit_price = (eff_base + addons_sum).quantize(Decimal("0.01"))
                    subtotal += (unit_price * qty).quantize(Decimal("0.01"))
                    prepared_lines.append(
                        (
                            f_obj,
                            chosen_var,
                            qty,
                            orig_unit,
                            unit_price,
                            saved_base,
                            disc_label,
                            eff_base,
                            addons_snap,
                        )
                    )

                applied_coupon = coupon_objs.get(c_code) if c_code else None
                discount_amount = (
                    applied_coupon.calculate_discount(subtotal)
                    if applied_coupon
                    else Decimal("0.00")
                )
                taxable_base = max(Decimal("0.00"), (subtotal - discount_amount).quantize(Decimal("0.01")))
                service_charge = (
                    (taxable_base * sc_pct / Decimal("100")).quantize(Decimal("0.01"))
                    if o_type == Order.OrderType.DINE_IN
                    else Decimal("0.00")
                )
                vat_amount = (
                    (taxable_base + service_charge) * vat_pct / Decimal("100")
                ).quantize(Decimal("0.01"))
                delivery_fee_amt = (
                    Decimal("0.00")
                    if (o_type != Order.OrderType.DELIVERY or taxable_base >= free_deliv_threshold)
                    else deliv_fee_cfg
                )
                total_amount = (
                    taxable_base + service_charge + vat_amount + delivery_fee_amt
                ).quantize(Decimal("0.01"))

                ord_obj = Order.objects.create(
                    customer=cust,
                    table=tbl,
                    order_type=o_type,
                    notes=o_notes,
                    delivery_address=cust.address if o_type == Order.OrderType.DELIVERY else "",
                    subtotal=subtotal,
                    coupon=applied_coupon,
                    coupon_code=applied_coupon.code if applied_coupon else "",
                    discount_amount=discount_amount,
                    vat_percentage_snapshot=vat_pct,
                    vat_amount=vat_amount,
                    service_charge_amount=service_charge,
                    delivery_fee_amount=delivery_fee_amt,
                    total_amount=total_amount,
                    status=o_status,
                )
                Order.objects.filter(pk=ord_obj.pk).update(created_at=ts, updated_at=ts)

                for (
                    f_obj,
                    chosen_var,
                    qty,
                    orig_unit,
                    unit_price,
                    saved_base,
                    disc_label,
                    eff_base,
                    addons_snap,
                ) in prepared_lines:
                    OrderItem.objects.create(
                        order=ord_obj,
                        food_item=f_obj,
                        food_name=f_obj.name,
                        variation_name=chosen_var.name if chosen_var else "",
                        variation_price=eff_base if chosen_var else None,
                        quantity=qty,
                        original_unit_price=orig_unit,
                        unit_price=unit_price,
                        item_discount_amount=saved_base,
                        discount_label=disc_label,
                        addons_snapshot=addons_snap,
                    )

                ref_prefix = {
                    Payment.PaymentMethod.BKASH: "BKASH",
                    Payment.PaymentMethod.STRIPE: "PI",
                    Payment.PaymentMethod.CARD: "SIM",
                    Payment.PaymentMethod.MOBILE_BANKING: "MFS",
                    Payment.PaymentMethod.CASH: "POS",
                }.get(p_method, "SEED")
                pay = Payment.objects.create(
                    order=ord_obj,
                    payment_method=p_method,
                    payment_status=p_status,
                    amount=total_amount,
                    transaction_reference=(
                        f"{ref_prefix}-{ord_obj.order_number[-6:]}"
                        if p_status == Payment.PaymentStatus.PAID
                        else ""
                    ),
                    paid_at=ts if p_status == Payment.PaymentStatus.PAID else None,
                )
                Payment.objects.filter(pk=pay.pk).update(created_at=ts, updated_at=ts)

        # ── 8. Realistic Customer Reviews & Ratings Across All 34 Dishes ──
        now = timezone.now()
        if reset_demo:
            FoodReview.objects.all().delete()

        reviewer_keys = [
            "customer",
            "sarah",
            "oliver",
            "emma",
            "noah",
            "sophia",
            "james",
            "chloe",
            "lucas",
            "mia",
            "ethan",
        ]
        # Track actual paid/completed order pairs so verified badges align with seeded orders
        verified_order_pairs = set(
            OrderItem.objects.filter(
                order__status__in=[
                    Order.OrderStatus.CONFIRMED,
                    Order.OrderStatus.PREPARING,
                    Order.OrderStatus.READY,
                    Order.OrderStatus.COMPLETED,
                ]
            ).values_list("order__customer_id", "food_item_id")
        )

        # Hand-crafted flagship reviews for hero signature dishes
        flagship_reviews: dict[str, list[tuple[str, int, str, str, str, int]]] = {
            "Old Dhaka Mutton Kacchi Biryani": [
                (
                    "oliver",
                    5,
                    "Authentic Old Dhaka aroma!",
                    "Tender saffron-kissed mutton that falls right off the bone, fragrant chinigura rice, and perfectly spiced potatoes. Best kacchi in Bashundhara.",
                    "Thank you so much, Oliver! Our kacchi chef slow-seals each handi fresh every morning—thrilled you loved it.",
                    6,
                ),
                (
                    "sophia",
                    5,
                    "Generous portion & incredible flavor",
                    "Ordered for family dinner with mint raita and borhani. Arrived piping hot and every grain of rice was fluffy and separate.",
                    "",
                    4,
                ),
                (
                    "noah",
                    4,
                    "Rich spices, worth the wait",
                    "Fantastic balance of ghee and whole spices without feeling overly oily. Slightly busy on Friday evening, so pre-order early!",
                    "Appreciate the honest feedback, Noah! We've added an extra dum batch on Friday nights to speed up service.",
                    2,
                ),
                (
                    "customer",
                    5,
                    "Our go-to weekend feast",
                    "Paired this with extra mint raita and smoked chicken chaap—everyone at our table was blown away.",
                    "",
                    1,
                ),
            ],
            "BBQ Smoked Chicken Pizza": [
                (
                    "customer",
                    5,
                    "Crisp wood-fired crust & smoky glaze",
                    "The charred crust edge with caramelized red onions and smoky BBQ chicken hits the spot every single time. Extra mozzarella add-on is a must.",
                    "Thanks John! Our 48-hour fermented dough and hickory glaze are kitchen favorites—glad you enjoyed the extra mozzarella!",
                    5,
                ),
                (
                    "emma",
                    5,
                    "Stayed crispy even on delivery",
                    "Delivered to Gulshan still hot and crisp. Plenty of tender chicken toppings and great smoky-sweet balance.",
                    "",
                    3,
                ),
                (
                    "james",
                    4,
                    "Super tasty, slightly sweet sauce",
                    "Loved the smoky chicken and blistered crust. I added chili flakes to balance the sweetness of the BBQ glaze—delicious overall.",
                    "",
                    2,
                ),
            ],
            "Chicken Tikka Tandoori Pizza": [
                (
                    "sarah",
                    5,
                    "Perfect fusion of tandoori & stone-baked crust",
                    "Charred tandoori chicken cubes with bell peppers and a crisp thin crust. Way better than chain pizzas.",
                    "Thank you, Sarah! Marinating the tikka overnight in our clay-oven spice blend makes all the difference.",
                    5,
                ),
                (
                    "noah",
                    5,
                    "Bold spices & melted mozzarella",
                    "Every slice was loaded with juicy tikka pieces and fresh cilantro. Great value for the quality.",
                    "",
                    2,
                ),
                (
                    "oliver",
                    4,
                    "Crowd-pleaser for dine-in",
                    "Shared two pizzas with friends at Table T-05—arrived fresh out of the oven in under 20 minutes.",
                    "",
                    1,
                ),
            ],
            "Double Smash Mutton Burger": [
                (
                    "noah",
                    5,
                    "Crispy lacy edges & juicy double patties",
                    "Proper smash burger technique! Melted aged cheddar, toasted brioche bun, and tangy house sauce make this unforgettable.",
                    "Thanks Noah! Our grill station presses every mutton patty to order for that signature caramelized crust.",
                    4,
                ),
                (
                    "customer",
                    5,
                    "Best smash burger in the neighborhood",
                    "Rich flavor, zero dryness, and the brioche holds together till the very last bite.",
                    "",
                    3,
                ),
                (
                    "emma",
                    4,
                    "Super filling—order with fries",
                    "Very juicy and flavorful. Quite heavy as a double stack, so come hungry!",
                    "",
                    1,
                ),
            ],
            "Naga Fire Chicken Wings": [
                (
                    "oliver",
                    5,
                    "Real Naga heat with addictive crunch",
                    "Finally a restaurant that respects authentic Naga chili flavor without drowning out the crispy wing coating! Garlic mayo dip cools it down nicely.",
                    "Love hearing that, Oliver! Our house Naga glaze is balanced specifically to keep both crunch and citrusy heat.",
                    5,
                ),
                (
                    "james",
                    4,
                    "Fiery & crispy—not for the faint-hearted",
                    "Packed a serious kick! Asked for medium spice next time and it was right in the sweet spot.",
                    "",
                    2,
                ),
                (
                    "sarah",
                    5,
                    "Best starter on the menu",
                    "Ordered twice in one week. Glaze is glossy, smoky, and spicy in the best way.",
                    "",
                    1,
                ),
            ],
            "Crispy Golden Prawn Tempura": [
                (
                    "sophia",
                    5,
                    "Feather-light crunch & jumbo tiger prawns",
                    "Zero grease, shatteringly crisp batter, and fresh sweet prawns inside. The dipping sauce complements it wonderfully.",
                    "Thank you, Sophia! We whisk our tempura batter ice-cold right before frying each batch.",
                    4,
                ),
                (
                    "emma",
                    5,
                    "Fresh seafood & elegant plating",
                    "Six generous prawns that actually taste fresh and sweet. Paired brilliantly with the mocktails.",
                    "",
                    2,
                ),
                (
                    "customer",
                    4,
                    "Light, crunchy appetizer",
                    "Great texture and quick prep time. Could use an extra lemon wedge on the side.",
                    "",
                    1,
                ),
            ],
            "Smoky Chicken Chaap & Butter Naan": [
                (
                    "emma",
                    5,
                    "Melt-in-your-mouth chaap & pillowy naan",
                    "Slow-seared tawa chaap with smoky charcoal aroma and warm brushed butter naan. Tastes like a refined heritage classic.",
                    "So glad you enjoyed it, Emma! Our garlic & butter naans come straight off the tandoor wall.",
                    4,
                ),
                (
                    "oliver",
                    5,
                    "Incredible spice marinade",
                    "Juicy thigh cut with rich mustard-nutty masala. Ordered extra buttered garlic naan to mop up every bit.",
                    "",
                    2,
                ),
                (
                    "sarah",
                    4,
                    "Comforting & flavorful dinner",
                    "Very tasty and aromatic. Portion of naan is generous enough to share.",
                    "",
                    1,
                ),
            ],
            "Warm Molten Chocolate Lava Cake": [
                (
                    "sophia",
                    5,
                    "Pure Belgian chocolate heaven",
                    "Crack the warm outer sponge and dark molten ganache flows right out. The cold vanilla ice cream contrast is perfection.",
                    "Thank you, Sophia! We bake every lava cake to order so the center stays gloriously molten.",
                    5,
                ),
                (
                    "noah",
                    5,
                    "Worth saving room for dessert",
                    "Rich dark cocoa—not overly sugary like typical restaurant lava cakes. Easily a 10/10 finish.",
                    "",
                    3,
                ),
                (
                    "james",
                    4,
                    "Decadent & arrives warm",
                    "Loved the warm cake and crisp top crust. Great for sharing between two people.",
                    "",
                    1,
                ),
            ],
        }

        # Category-aware realistic review templates for all remaining dishes
        category_templates: dict[str, list[tuple[int, str, str, str]]] = {
            "Pizza": [
                (5, "Artisan blistered crust!", "The {dish} came straight out of the stone oven with bubbling cheese and crisp edges. Top-notch ingredients.", "Thank you for dining with us! Glad our stone-oven crust hit the mark."),
                (5, "Fresh toppings & balanced sauce", "Loved every bite of the {dish}. Fresh herbs, rich tomato base, and generous toppings without getting soggy.", ""),
                (4, "Delicious wood-fired pie", "Really solid flavor on the {dish}. Arrived hot and sliced cleanly—great for sharing with friends.", ""),
                (4, "Great crust texture", "Light, airy dough with a nice char. The {dish} pairs wonderfully with garlic herb dip.", ""),
            ],
            "Burger": [
                (5, "Juicy, messy, and unforgettable", "The {dish} had a buttery toasted brioche bun, crisp toppings, and super flavorful seasoning throughout.", "Appreciate the love! Our kitchen grills every patty fresh to order."),
                (5, "Best craft burger around", "Ordered the {dish} with extra cheddar and crispy fries—spot-on texture and balanced house sauce.", ""),
                (4, "Generous & satisfying", "Really tasty {dish} with fresh lettuce and crunchy bite. Quick prep time too.", ""),
                (3, "Tasty patty, bun slightly soft on delivery", "The flavor of the {dish} was great, though delivery steam softened the bottom bun slightly. Better enjoyed dine-in!", "Thanks for the helpful note! We've switched to vented burger boxes for delivery to keep buns crisp."),
            ],
            "Fast Food": [
                (5, "Super crispy & addictive", "The {dish} arrived piping hot with unbeatable crunch and bold seasoning. Vanished from our table in minutes!", "Thrilled you enjoyed the {dish}! Made fresh per ticket so it stays crispy."),
                (4, "Ideal snack for sharing", "Generous portion of {dish} with dipping sauce that ties everything together nicely.", ""),
                (5, "Freshly fried, never greasy", "Impressed by how clean and crisp the {dish} tasted. Easily beats regular fast-food chains.", ""),
                (4, "Quick & crowd-pleasing", "Ordered the {dish} alongside drinks—fast service and consistently great taste.", ""),
            ],
            "Rice and Meals": [
                (5, "Rich, aromatic comfort meal", "The {dish} was packed with layered spices, tender meat, and generous portion size. Truly restaurant-quality craft.", "Thank you! Our chefs slow-cook the sauces and spice blends fresh daily."),
                (5, "Authentic flavor & hearty portion", "Every spoonful of the {dish} tasted fresh and balanced. Easily enough for a filling lunch or dinner.", ""),
                (4, "Well-seasoned & served hot", "Enjoyed the {dish} during dine-in at Bashundhara. Warm presentation and attentive staff.", ""),
                (4, "Great value for money", "Flavorful, aromatic, and cleanly packed for takeaway. Will definitely reorder the {dish}.", ""),
            ],
            "Drinks": [
                (5, "Refreshing & perfectly balanced", "The {dish} was chilled to perfection—vibrant flavor without being overly syrupy. Great pairing with spicy mains!", "Glad you loved the {dish}! Our bar blends every drink fresh with real fruit & espresso."),
                (5, "Café-grade quality", "Smooth, creamy, and beautifully served. The {dish} is my favorite drink on the menu.", ""),
                (4, "Crisp & invigorating", "Really refreshing {dish}. Requested less ice and the kitchen followed the note perfectly.", ""),
                (4, "Nice presentation & taste", "Loved the bright aroma and cool finish of the {dish} on a warm Dhaka afternoon.", ""),
            ],
            "Desserts": [
                (5, "Patisserie-level dessert!", "The {dish} had the ideal balance of sweetness and silky texture. Best way to end dinner at Saffron Lounge.", "Thank you! Our pastry station prepares small batches fresh every day."),
                (5, "Rich, indulgent & fresh", "Freshly plated and full of flavor—everyone at our table fought over the last spoonful of the {dish}.", ""),
                (4, "Sweet finish without being heavy", "Really enjoyed the {dish} with coffee. Elegant presentation and generous slice.", ""),
                (4, "Fresh ingredients shine", "Clean, rich flavor and lovely texture. Definitely worth adding the {dish} to your order.", ""),
            ],
        }

        seeded_reviews_count = 0
        for f_idx, (f_name, f_obj) in enumerate(food_objs.items()):
            root_cat_name = (
                f_obj.category.parent.name if f_obj.category.parent else f_obj.category.name
            )
            if f_name in flagship_reviews:
                specs = flagship_reviews[f_name]
                for r_idx, (u_key, rating, title, comment, reply, days_ago) in enumerate(specs):
                    reviewer = user_map[u_key]
                    is_verified = (
                        (reviewer.id, f_obj.id) in verified_order_pairs
                        or r_idx < 3
                    )
                    rev_ts = now - timedelta(days=days_ago, hours=(f_idx + r_idx) % 9)
                    rev, created = FoodReview.objects.get_or_create(
                        food_item=f_obj,
                        user=reviewer,
                        defaults={
                            "rating": rating,
                            "title": title,
                            "comment": comment,
                            "is_verified_purchase": is_verified,
                            "is_approved": True,
                            "admin_reply": reply,
                            "admin_replied_at": (rev_ts + timedelta(hours=3)) if reply else None,
                        },
                    )
                    if created:
                        FoodReview.objects.filter(pk=rev.pk).update(
                            created_at=rev_ts, updated_at=rev_ts
                        )
                        # Add realistic helpful upvotes from other users
                        voters = [
                            user_map[k]
                            for k in reviewer_keys
                            if k != u_key
                        ][: max(0, 3 - r_idx)]
                        if voters:
                            rev.helpful_voters.add(*voters)
                        seeded_reviews_count += 1
            else:
                tpls = category_templates.get(root_cat_name, category_templates["Rice and Meals"])
                num_reviews = 3 if f_idx % 3 != 0 else 4
                for r_idx in range(num_reviews):
                    u_key = reviewer_keys[(f_idx + r_idx) % len(reviewer_keys)]
                    reviewer = user_map[u_key]
                    rating, raw_title, raw_comment, raw_reply = tpls[r_idx % len(tpls)]
                    title = raw_title.format(dish=f_name)
                    comment = raw_comment.format(dish=f_name)
                    # Attach owner reply on featured items or constructive 3-star reviews
                    reply = (
                        raw_reply.format(dish=f_name)
                        if raw_reply and (f_obj.is_featured or rating <= 3 or r_idx == 0 and f_idx % 3 == 0)
                        else ""
                    )
                    is_verified = (
                        (reviewer.id, f_obj.id) in verified_order_pairs
                        or r_idx < 2
                    )
                    rev_ts = now - timedelta(days=2 + ((f_idx + r_idx * 3) % 18), hours=(r_idx * 4) % 12)
                    rev, created = FoodReview.objects.get_or_create(
                        food_item=f_obj,
                        user=reviewer,
                        defaults={
                            "rating": rating,
                            "title": title,
                            "comment": comment,
                            "is_verified_purchase": is_verified,
                            "is_approved": True,
                            "admin_reply": reply,
                            "admin_replied_at": (rev_ts + timedelta(hours=4)) if reply else None,
                        },
                    )
                    if created:
                        FoodReview.objects.filter(pk=rev.pk).update(
                            created_at=rev_ts, updated_at=rev_ts
                        )
                        if r_idx == 0:
                            voters = [
                                user_map[k]
                                for k in reviewer_keys
                                if k != u_key
                            ][: 1 + (f_idx % 3)]
                            rev.helpful_voters.add(*voters)
                        seeded_reviews_count += 1

        # Seed 2 hidden/pending moderation reviews so /admin/reviews showcases Hidden filter & 1-click Publish
        moderation_samples = [
            (
                "BBQ Smoked Chicken Pizza",
                "daniel",
                2,
                "Delivery arrived lukewarm during rain",
                "The crust flavor was fine, though traffic delayed my rider by 15 minutes during heavy rain.",
                3,
            ),
            (
                "Naga Fire Chicken Wings",
                "ethan",
                3,
                "Too spicy for kids—mark spice level clearly",
                "Tasty crispy coating, just much hotter than we expected! Would appreciate a clear chili meter on the menu.",
                1,
            ),
        ]
        for mod_dish, mod_user, mod_rating, mod_title, mod_comment, mod_days in moderation_samples:
            f_obj = food_objs.get(mod_dish)
            u_obj = user_map.get(mod_user)
            if f_obj and u_obj:
                mod_ts = now - timedelta(days=mod_days, hours=5)
                rev, created = FoodReview.objects.get_or_create(
                    food_item=f_obj,
                    user=u_obj,
                    defaults={
                        "rating": mod_rating,
                        "title": mod_title,
                        "comment": mod_comment,
                        "is_verified_purchase": (u_obj.id, f_obj.id) in verified_order_pairs,
                        "is_approved": False,
                        "admin_reply": "",
                        "admin_replied_at": None,
                    },
                )
                if created:
                    FoodReview.objects.filter(pk=rev.pk).update(
                        created_at=mod_ts, updated_at=mod_ts
                    )
                    seeded_reviews_count += 1

        # ── 9. Pre-loaded Showcase Cart for Demo Customer (`customer`) ─────
        demo_customer = user_map.get("customer")
        if demo_customer is not None:
            demo_cart, _ = Cart.objects.get_or_create(user=demo_customer)
            if reset_demo:
                demo_cart.items.all().delete()
            if not demo_cart.items.exists():
                bbq_pizza = food_objs.get("BBQ Smoked Chicken Pizza")
                sparkler = food_objs.get("Mango Passionfruit Sparkler")
                extra_cheese = addon_objs.get("Extra Mozzarella Cheese")
                if bbq_pizza is not None:
                    lg_pizza_var = variations_by_food.get(bbq_pizza.id, {}).get('Large (12")')
                    sig = str(extra_cheese.id) if extra_cheese else ""
                    ci_pizza = CartItem.objects.create(
                        cart=demo_cart,
                        food_item=bbq_pizza,
                        variation=lg_pizza_var,
                        variation_key=str(lg_pizza_var.id) if lg_pizza_var else "",
                        quantity=1,
                        addons_signature=sig,
                    )
                    if extra_cheese is not None:
                        ci_pizza.addons.add(extra_cheese)
                if sparkler is not None:
                    lg_drink_var = variations_by_food.get(sparkler.id, {}).get("Large (500ml)")
                    CartItem.objects.create(
                        cart=demo_cart,
                        food_item=sparkler,
                        variation=lg_drink_var,
                        variation_key=str(lg_drink_var.id) if lg_drink_var else "",
                        quantity=2,
                        addons_signature="",
                    )

        bump_menu_cache()
        invalidate_dashboard_cache()
        invalidate_settings_cache()

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {Category.objects.count()} categories, {FoodItem.objects.count()} dishes, "
                f"{FoodAddOn.objects.count()} add-ons, {FoodReview.objects.count()} reviews "
                f"(+{seeded_reviews_count} new), {Coupon.objects.count()} coupons, "
                f"and {Order.objects.count()} orders (BDT ৳, Bashundhara R/A Dhaka)."
            )
        )
