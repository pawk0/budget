### Case 1: Prevent Parent Deletion with Children

```python
from sqlmodel import Field, Relationship, SQLModel


class Parent(SQLModel, table=True):
    id: int = Field(primary_key=True)
    name: str
    # Passive deletes lets database handle constraints
    children: list["Child"] = Relationship(back_populates="parent", passive_deletes="all")


class Child(SQLModel, table=True):
    id: int = Field(primary_key=True)
    name: str
    parent_id: int = Field(
        foreign_key="parent.id",
        ondelete="RESTRICT"  # Database prevents parent deletion
    )
    parent: Parent = Relationship(back_populates="children")
```

### Case 2: Auto-Delete Children with Parent

```python
from sqlmodel import Field, Relationship, SQLModel


class Parent(SQLModel, table=True):
    id: int = Field(primary_key=True)
    name: str
    # Both ORM and database cascades
    children: list["Child"] = Relationship(
        back_populates="parent",
        cascade_delete=True,  # SQLAlchemy deletes children
        passive_deletes=False  # Let ORM handle it
    )


class Child(SQLModel, table=True):
    id: int = Field(primary_key=True)
    name: str
    parent_id: int = Field(
        foreign_key="parent.id",
        ondelete="CASCADE"  # Database cascades deletions
    )
    parent: Parent = Relationship(back_populates="children")
```

### Key Parameters:

1. **ondelete** (Field parameter):
    - `RESTRICT`: Database blocks parent deletion (Case 1)
    - `CASCADE`: Database auto-deletes children (Case 2)

2. **cascade_delete** (Relationship parameter):
    - `True`: SQLAlchemy will delete children (Case 2)
    - Omitted/False for Case 1

3. **passive_deletes** (Relationship parameter):
    - `"all"`: Disables SQLAlchemy's cascade, lets database enforce constraints (Case 1)
    - `False`: Lets SQLAlchemy handle cascading (Case 2)