"""add_user_token_version

Revision ID: d1f3a9c2e801
Revises: c4e91a8b2041
Create Date: 2026-12-11 10:16:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd1f3a9c2e801'
down_revision: Union[str, None] = 'c4e91a8b2041'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('token_version', sa.Integer(), server_default='1', nullable=False),
    )


def downgrade() -> None:
    op.drop_column('users', 'token_version')
