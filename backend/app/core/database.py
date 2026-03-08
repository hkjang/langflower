from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from sqlalchemy import text

from app.core.config import settings

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DEBUG,
    future=True,
)

async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)

Base = declarative_base()


async def get_db() -> AsyncSession:
    async with async_session_maker() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # Lightweight runtime migration for existing SQLite DBs.
        flow_columns = await conn.execute(text("PRAGMA table_info(flows)"))
        flow_column_names = {row[1] for row in flow_columns.fetchall()}
        if "flow_kind" not in flow_column_names:
            await conn.execute(text("ALTER TABLE flows ADD COLUMN flow_kind VARCHAR(20) NOT NULL DEFAULT 'real'"))
        if "owner_user_id" not in flow_column_names:
            await conn.execute(text("ALTER TABLE flows ADD COLUMN owner_user_id VARCHAR(36)"))

        # Backfill missing flow owners using owner access entries when available.
        missing_owner_flows = await conn.execute(
            text("SELECT id FROM flows WHERE owner_user_id IS NULL")
        )
        for row in missing_owner_flows.fetchall():
            flow_id = row[0]
            owner_access = await conn.execute(
                text(
                    """
                    SELECT user_id
                    FROM flow_accesses
                    WHERE flow_id = :flow_id AND access_level = 'owner'
                    ORDER BY created_at ASC
                    LIMIT 1
                    """
                ),
                {"flow_id": flow_id},
            )
            owner_row = owner_access.fetchone()
            if owner_row and owner_row[0]:
                await conn.execute(
                    text("UPDATE flows SET owner_user_id = :owner_user_id WHERE id = :flow_id"),
                    {"owner_user_id": owner_row[0], "flow_id": flow_id},
                )
