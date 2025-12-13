from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from coworking_app.models import (
    Booking,
    BookingLedger,
    BookingStatus,
    CompanyHourBank,
    MeetingRoom,
)


class BookingError(Exception):
    pass


@dataclass(frozen=True)
class RemainingMinutes:
    starting_minutes: int
    ledger_minutes: int

    @property
    def remaining(self) -> int:
        return self.starting_minutes + self.ledger_minutes


def _duration_minutes(start_at: datetime, end_at: datetime) -> int:
    minutes = int((end_at - start_at).total_seconds() // 60)
    return minutes


def get_remaining_minutes(db: Session, *, company_id: int, location_id: int) -> tuple[CompanyHourBank, RemainingMinutes]:
    bank = db.scalar(
        select(CompanyHourBank).where(
            CompanyHourBank.company_id == company_id,
            CompanyHourBank.location_id == location_id,
        )
    )
    if not bank:
        raise BookingError("No dedicated hours configured for this company at this location")

    ledger_sum = db.scalar(
        select(func.coalesce(func.sum(BookingLedger.delta_minutes), 0)).where(
            BookingLedger.hour_bank_id == bank.id
        )
    )

    return bank, RemainingMinutes(starting_minutes=bank.starting_minutes, ledger_minutes=int(ledger_sum or 0))


def assert_room_available(db: Session, *, room_id: int, start_at: datetime, end_at: datetime) -> None:
    # Overlap rule: start < existing.end AND end > existing.start
    conflict = db.scalar(
        select(Booking.id)
        .where(
            Booking.room_id == room_id,
            Booking.status == BookingStatus.ACTIVE,
            Booking.start_at < end_at,
            Booking.end_at > start_at,
        )
        .limit(1)
    )
    if conflict:
        raise BookingError("That room is already booked for the selected time")


def create_booking(
    db: Session,
    *,
    room_id: int,
    company_id: int,
    booked_by_user_id: int,
    title: str,
    start_at: datetime,
    end_at: datetime,
) -> Booking:
    if end_at <= start_at:
        raise BookingError("End time must be after start time")

    minutes = _duration_minutes(start_at, end_at)
    if minutes <= 0:
        raise BookingError("Booking duration must be at least 1 minute")

    room = db.scalar(select(MeetingRoom).where(MeetingRoom.id == room_id, MeetingRoom.is_active.is_(True)))
    if not room:
        raise BookingError("Room not found")

    assert_room_available(db, room_id=room_id, start_at=start_at, end_at=end_at)

    bank, remaining = get_remaining_minutes(db, company_id=company_id, location_id=room.location_id)
    if remaining.remaining < minutes:
        raise BookingError("Not enough dedicated hours remaining for this location")

    booking = Booking(
        room_id=room_id,
        booked_by_user_id=booked_by_user_id,
        company_id=company_id,
        title=title.strip() or "Meeting",
        start_at=start_at,
        end_at=end_at,
        status=BookingStatus.ACTIVE,
    )
    db.add(booking)
    db.flush()  # assigns booking.id

    db.add(
        BookingLedger(
            hour_bank_id=bank.id,
            booking_id=booking.id,
            delta_minutes=-minutes,
            note=f"Booking #{booking.id}: {minutes} min",
        )
    )

    return booking


def cancel_booking(db: Session, *, booking_id: int, actor_user_id: int) -> Booking:
    booking = db.scalar(select(Booking).where(Booking.id == booking_id))
    if not booking:
        raise BookingError("Booking not found")

    if booking.status == BookingStatus.CANCELLED:
        return booking

    minutes = _duration_minutes(booking.start_at, booking.end_at)

    room = db.scalar(select(MeetingRoom).where(MeetingRoom.id == booking.room_id))
    if not room:
        raise BookingError("Room not found")

    bank, _ = get_remaining_minutes(db, company_id=booking.company_id, location_id=room.location_id)

    booking.status = BookingStatus.CANCELLED

    db.add(
        BookingLedger(
            hour_bank_id=bank.id,
            booking_id=booking.id,
            delta_minutes=minutes,
            note=f"Cancel booking #{booking.id}: refund {minutes} min (actor {actor_user_id})",
        )
    )

    return booking
