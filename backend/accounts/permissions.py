from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import User


class IsAdminRole(BasePermission):
    message = "Administrator privileges are required to perform this action."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_admin_role
        )


class IsAdminOrStaffRole(BasePermission):
    message = "Administrator or staff privileges are required to perform this action."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.is_admin_role or request.user.is_staff_role)
        )


class IsCustomerRole(BasePermission):
    message = "Only authenticated customer accounts can perform this action."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.CUSTOMER
        )


class IsAdminOrReadOnly(BasePermission):
    message = "Only administrators can modify this resource."

    def has_permission(self, request, view) -> bool:
        if request.method in SAFE_METHODS:
            return True
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_admin_role
        )
