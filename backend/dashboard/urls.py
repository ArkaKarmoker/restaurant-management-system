from django.urls import path

from .views import DashboardStatisticsAPIView, SalesReportAPIView

urlpatterns = [
    path("dashboard/", DashboardStatisticsAPIView.as_view(), name="admin-dashboard"),
    path("reports/sales/", SalesReportAPIView.as_view(), name="sales-report"),
]
