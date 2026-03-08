from __future__ import annotations

import os
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.database import Organization

DEFAULT_LANGFLOW_DB_CANDIDATES = [
    "C:/Users/gagag/AppData/Roaming/com.LangflowDesktop/data/database.db",
    "C:/Users/gagag/AppData/Roaming/LangflowDesktop/data/database.db",
    os.path.expanduser("~/.langflow/database.db"),
]


def _clean_optional_str(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _find_existing_default_db_path() -> str | None:
    for path in DEFAULT_LANGFLOW_DB_CANDIDATES:
        if os.path.exists(path):
            return path
    return None


async def get_langflow_connection_config(
    db: AsyncSession,
    organization_id: str,
) -> dict[str, Any]:
    result = await db.execute(
        select(Organization.settings).where(Organization.id == organization_id)
    )
    org_settings = result.scalar_one_or_none() or {}
    if not isinstance(org_settings, dict):
        org_settings = {}

    langflow_settings = org_settings.get("langflow") or {}
    if not isinstance(langflow_settings, dict):
        langflow_settings = {}

    configured_db_path = _clean_optional_str(langflow_settings.get("db_path"))
    configured_api_url = _clean_optional_str(langflow_settings.get("api_url"))

    resolved_db_path = ""
    if configured_db_path:
        if os.path.exists(configured_db_path):
            resolved_db_path = configured_db_path
    else:
        resolved_db_path = _find_existing_default_db_path() or ""

    resolved_api_url = configured_api_url or settings.LANGFLOW_API_URL

    return {
        "configured": {
            "db_path": configured_db_path or "",
            "api_url": configured_api_url or "",
        },
        "resolved": {
            "db_path": resolved_db_path,
            "api_url": resolved_api_url,
        },
        "db_connected": bool(resolved_db_path),
    }


async def update_langflow_connection_config(
    db: AsyncSession,
    organization_id: str,
    db_path: str | None,
    api_url: str | None,
) -> dict[str, Any]:
    result = await db.execute(select(Organization).where(Organization.id == organization_id))
    org = result.scalar_one_or_none()
    if org is None:
        raise ValueError("organization not found")

    settings_obj = org.settings if isinstance(org.settings, dict) else {}
    settings_obj = dict(settings_obj)
    langflow_settings = settings_obj.get("langflow") or {}
    if not isinstance(langflow_settings, dict):
        langflow_settings = {}
    langflow_settings = dict(langflow_settings)

    cleaned_db_path = _clean_optional_str(db_path)
    cleaned_api_url = _clean_optional_str(api_url)

    langflow_settings["db_path"] = cleaned_db_path or ""
    langflow_settings["api_url"] = cleaned_api_url or ""
    settings_obj["langflow"] = langflow_settings

    org.settings = settings_obj
    await db.commit()

    return await get_langflow_connection_config(db, organization_id)
