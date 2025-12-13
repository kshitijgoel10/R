from __future__ import annotations

import enum
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Role(str, enum.Enum):
    TEAM = "TEAM"
    COMPANY_ADMIN = "COMPANY_ADMIN"
    EMPLOYEE = "EMPLOYEE"


class BookingStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    CANCELLED = "CANCELLED"


class Location(Base):
    __tablename__ = "locations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)

    rooms: Mapped[list[MeetingRoom]] = relationship(back_populates="location")


class MeetingRoom(Base):
    __tablename__ = "meeting_rooms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    location_id: Mapped[int] = mapped_column(ForeignKey("locations.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    capacity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    location: Mapped[Location] = relationship(back_populates="rooms")
    bookings: Mapped[list[Booking]] = relationship(back_populates="room")

    __table_args__ = (UniqueConstraint("location_id", "name", name="uq_room_location_name"),)


class Company(Base):
    __tablename__ = "companies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)

    users: Mapped[list[User]] = relationship(back_populates="company")
    hour_banks: Mapped[list[CompanyHourBank]] = relationship(back_populates="company")


class CompanyHourBank(Base):
    """Dedicated hours bank per company per location.

    We track credits via a simple ledger (BookingLedger) and compute remaining = starting + sum(ledger).
    This makes cancel/refund and adjustments easy and auditable.
    """

    __tablename__ = "company_hour_banks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), nullable=False)
    location_id: Mapped[int] = mapped_column(ForeignKey("locations.id"), nullable=False)

    # Starting allocation in minutes (e.g., 10 hours = 600 minutes)
    starting_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    company: Mapped[Company] = relationship(back_populates="hour_banks")
    location: Mapped[Location] = relationship()
    ledger_entries: Mapped[list[BookingLedger]] = relationship(back_populates="hour_bank")

    __table_args__ = (
        UniqueConstraint("company_id", "location_id", name="uq_company_location_bank"),
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[Role] = mapped_column(Enum(Role), nullable=False)
    company_id: Mapped[int | None] = mapped_column(ForeignKey("companies.id"), nullable=True)

    company: Mapped[Company | None] = relationship(back_populates="users")


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("meeting_rooms.id"), nullable=False)
    booked_by_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), nullable=False)

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), nullable=False)
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), nullable=False)

    status: Mapped[BookingStatus] = mapped_column(Enum(BookingStatus), nullable=False, default=BookingStatus.ACTIVE)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), nullable=False, default=datetime.utcnow)

    room: Mapped[MeetingRoom] = relationship(back_populates="bookings")
    booked_by: Mapped[User] = relationship()
    company: Mapped[Company] = relationship()

    ledger_entries: Mapped[list[BookingLedger]] = relationship(back_populates="booking")


class BookingLedger(Base):
    __tablename__ = "booking_ledger"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    hour_bank_id: Mapped[int] = mapped_column(ForeignKey("company_hour_banks.id"), nullable=False)
    booking_id: Mapped[int | None] = mapped_column(ForeignKey("bookings.id"), nullable=True)

    # delta_minutes: negative for consumption, positive for refund/adjustment
    delta_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), nullable=False, default=datetime.utcnow)

    hour_bank: Mapped[CompanyHourBank] = relationship(back_populates="ledger_entries")
    booking: Mapped[Booking | None] = relationship(back_populates="ledger_entries")
