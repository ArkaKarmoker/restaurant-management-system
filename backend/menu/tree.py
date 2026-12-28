"""
DFS Category Hierarchy Builder & Descendant Lookup cached in Redis.
"""
from __future__ import annotations

from typing import Any

from django.db.models import Count, Q

from config.cache_utils import CATEGORY_TREE_CACHE_KEY, safe_cache_get, safe_cache_set

from .models import Category


def get_category_tree_dfs() -> list[dict[str, Any]]:
    """
    Traverse the Category adjacency list via Depth-First Search (DFS),
    aggregating direct and subtree dish counts, and cache in Redis for 1 hour.
    """
    cached_tree = safe_cache_get(CATEGORY_TREE_CACHE_KEY)
    if cached_tree is not None:
        return cached_tree

    categories = list(
        Category.objects.annotate(
            food_count=Count("foods", distinct=True),
            available_food_count=Count(
                "foods",
                filter=Q(foods__is_available=True)
                & (Q(foods__stock_quantity__isnull=True) | Q(foods__stock_quantity__gt=0)),
                distinct=True,
            ),
        ).order_by("name")
    )

    by_id = {cat.id: cat for cat in categories}
    adj_list: dict[int, list[Category]] = {cat.id: [] for cat in categories}
    roots: list[Category] = []

    for cat in categories:
        if cat.parent_id and cat.parent_id in by_id and cat.parent_id != cat.id:
            adj_list[cat.parent_id].append(cat)
        else:
            roots.append(cat)

    visited: set[int] = set()

    def dfs(node: Category) -> dict[str, Any]:
        visited.add(node.id)
        children_nodes: list[dict[str, Any]] = []
        subtree_total = int(getattr(node, "food_count", 0) or 0)
        subtree_available = int(getattr(node, "available_food_count", 0) or 0)

        for child in adj_list.get(node.id, []):
            if child.id in visited:
                continue
            child_dict = dfs(child)
            children_nodes.append(child_dict)
            subtree_total += child_dict["total_food_count"]
            subtree_available += child_dict["total_available_food_count"]

        return {
            "id": node.id,
            "name": node.name,
            "slug": node.slug,
            "icon": node.icon,
            "description": node.description,
            "parent": node.parent_id,
            "food_count": int(getattr(node, "food_count", 0) or 0),
            "available_food_count": int(getattr(node, "available_food_count", 0) or 0),
            "total_food_count": subtree_total,
            "total_available_food_count": subtree_available,
            "children": children_nodes,
        }

    tree = [dfs(root) for root in roots if root.id not in visited]
    safe_cache_set(CATEGORY_TREE_CACHE_KEY, tree, timeout=3600)
    return tree


def get_descendant_category_ids(root_id: int) -> list[int]:
    """
    Return [root_id, ...all descendant subcategory IDs] using DFS over the cached tree.
    """
    tree = get_category_tree_dfs()

    def collect_all(node: dict[str, Any]) -> list[int]:
        ids = [node["id"]]
        for child in node.get("children", []):
            ids.extend(collect_all(child))
        return ids

    def find_and_collect(nodes: list[dict[str, Any]]) -> list[int] | None:
        for node in nodes:
            if node["id"] == root_id:
                return collect_all(node)
            found = find_and_collect(node.get("children", []))
            if found is not None:
                return found
        return None

    result = find_and_collect(tree)
    return result if result is not None else [root_id]
