#!/usr/bin/env python3
"""
Seed the database with an initial admin user
"""
import asyncio
import uuid
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from app.core.config import settings
from app.models.database import Base, User, Organization
from app.api.auth import hash_password

async def seed():
    # Create engine
    engine = create_async_engine(settings.DATABASE_URL, echo=False)
    async_session_maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    # Create tables
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with async_session_maker() as session:
        # Check if admin already exists
        from sqlalchemy import select
        stmt = select(User).where(User.email == "admin@langflow.ai")
        result = await session.execute(stmt)
        existing_admin = result.scalar()

        if existing_admin:
            print("[INFO] Admin user already exists: admin@langflow.ai")
            await session.close()
            await engine.dispose()
            return

        # Create default organization
        org = Organization(
            id=str(uuid.uuid4()),
            name="Default Organization",
            settings={},
        )
        session.add(org)
        await session.flush()

        # Create admin user
        admin = User(
            id=str(uuid.uuid4()),
            email="admin@langflow.ai",
            full_name="Admin",
            hashed_password=hash_password("admin123"),
            role="owner",
            is_active=True,
            organization_id=org.id,
        )
        session.add(admin)

        # Create viewer user for testing
        viewer = User(
            id=str(uuid.uuid4()),
            email="viewer@langflow.ai",
            full_name="Viewer",
            hashed_password=hash_password("viewer123"),
            role="viewer",
            is_active=True,
            organization_id=org.id,
        )
        session.add(viewer)

        # Create editor user for testing
        editor = User(
            id=str(uuid.uuid4()),
            email="editor@langflow.ai",
            full_name="Editor",
            hashed_password=hash_password("editor123"),
            role="editor",
            is_active=True,
            organization_id=org.id,
        )
        session.add(editor)

        try:
            await session.commit()
            print("\n[SUCCESS] Database seeded successfully!\n")
            print("=" * 50)
            print("Test Accounts:")
            print("=" * 50)
            print("[ADMIN]")
            print("   Email: admin@langflow.ai")
            print("   Password: admin123")
            print()
            print("[EDITOR]")
            print("   Email: editor@langflow.ai")
            print("   Password: editor123")
            print()
            print("[VIEWER]")
            print("   Email: viewer@langflow.ai")
            print("   Password: viewer123")
            print("=" * 50)
        except Exception as e:
            await session.rollback()
            print(f"[ERROR] Error seeding database: {e}")
            raise
        finally:
            await session.close()
            await engine.dispose()

if __name__ == "__main__":
    asyncio.run(seed())
