"""neutral_profile_defaults

Revision ID: c4e91a8b2041
Revises: b8d4e1f23c09
Create Date: 2026-12-10 14:11:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c4e91a8b2041'
down_revision: Union[str, None] = 'b8d4e1f23c09'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('professional_profiles') as batch_op:
        batch_op.alter_column(
            'years_experience',
            existing_type=sa.Float(),
            nullable=True,
        )


def downgrade() -> None:
    op.execute("UPDATE professional_profiles SET years_experience = 0.0 WHERE years_experience IS NULL")
    with op.batch_alter_table('professional_profiles') as batch_op:
        batch_op.alter_column(
            'years_experience',
            existing_type=sa.Float(),
            nullable=False,
        )
