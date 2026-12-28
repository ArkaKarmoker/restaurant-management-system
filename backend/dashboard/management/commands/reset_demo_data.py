from django.core.management.base import BaseCommand

from config.demo_mode import perform_full_demo_reset


class Command(BaseCommand):
    help = (
        "Wipes visitor-created test artifacts and restores the pristine "
        "Saffron Lounge demo dataset cleanly (ideal for cron jobs / Render)."
    )

    def handle(self, *args, **options):
        result = perform_full_demo_reset()
        summary = result["summary"]
        self.stdout.write(
            self.style.SUCCESS(
                f"Demo environment reset complete at {result['reset_at']}: "
                f"{summary['users']} users, {summary['categories']} categories, "
                f"{summary['foods']} foods, {summary['tables']} tables, "
                f"{summary['orders']} orders, {summary['reviews']} reviews."
            )
        )
