from __future__ import annotations

import os
from datetime import datetime

from fastapi import Depends, FastAPI, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from starlette.middleware.sessions import SessionMiddleware

from coworking_app.auth import CurrentUser, get_current_user, get_db, require_role, verify_password
from coworking_app.db import engine
from coworking_app.models import (
    Base,
    Booking,
    BookingLedger,
    BookingStatus,
    Company,
    CompanyHourBank,
    Location,
    MeetingRoom,
    Role,
    User,
)
from coworking_app.services.booking import BookingError, cancel_booking, create_booking, get_remaining_minutes


def _dt_from_local(dt_str: str) -> datetime:
    # Expects HTML datetime-local format: "YYYY-MM-DDTHH:MM" (naive)
    try:
        return datetime.fromisoformat(dt_str)
    except ValueError as e:
        raise HTTPException(status_code=400, detail="Invalid datetime format") from e


def flash(request: Request, message: str) -> None:
    request.session["flash"] = message


def pop_flash(request: Request) -> str | None:
    return request.session.pop("flash", None)


app = FastAPI(title="Coworking Space Manager")

app.add_middleware(
    SessionMiddleware,
    secret_key=os.getenv("SESSION_SECRET", "dev-secret-change-me"),
    same_site="lax",
    https_only=False,
)

app.mount("/static", StaticFiles(directory="coworking_app/static"), name="static")

templates = Jinja2Templates(directory="coworking_app/templates")


@app.on_event("startup")
def _startup_create_tables() -> None:
    # Ensures app boots even before running the seed script.
    Base.metadata.create_all(bind=engine)


@app.exception_handler(HTTPException)
def _http_exception_handler(request: Request, exc: HTTPException):
    if exc.status_code == 401 and request.url.path != "/login":
        return RedirectResponse(url="/login", status_code=303)
    return HTMLResponse(content=str(exc.detail), status_code=exc.status_code)


@app.get("/login", response_class=HTMLResponse)
def login_page(request: Request):
    return templates.TemplateResponse(
        "login.html",
        {"request": request, "flash": pop_flash(request), "me": None},
    )


@app.post("/login")
def login_action(
    request: Request,
    email: str = Form(...),
    password: str = Form(...),
    db: Session = Depends(get_db),
):
    user = db.scalar(select(User).where(User.email == email.strip().lower()))
    if not user or not verify_password(password, user.password_hash):
        flash(request, "Invalid email or password")
        return RedirectResponse(url="/login", status_code=303)

    request.session["user_id"] = user.id
    return RedirectResponse(url="/", status_code=303)


@app.post("/logout")
def logout(request: Request):
    request.session.clear()
    return RedirectResponse(url="/login", status_code=303)


@app.get("/", response_class=HTMLResponse)
def dashboard(
    request: Request,
    me: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    locations = db.scalars(select(Location).order_by(Location.name)).all()
    rooms = db.scalars(
        select(MeetingRoom).where(MeetingRoom.is_active.is_(True)).order_by(MeetingRoom.location_id, MeetingRoom.name)
    ).all()

    companies = db.scalars(select(Company).order_by(Company.name)).all()

    # Bookings list
    bookings_q = select(Booking).where(Booking.status == BookingStatus.ACTIVE).order_by(Booking.start_at.asc())
    if me.role != Role.TEAM:
        if not me.company_id:
            raise HTTPException(status_code=400, detail="User missing company")
        bookings_q = bookings_q.where(Booking.company_id == me.company_id)

    bookings = db.scalars(bookings_q.limit(200)).all()

    # Remaining minutes per location (for non-team)
    remaining_by_location: dict[int, int] = {}
    if me.role != Role.TEAM and me.company_id:
        for loc in locations:
            try:
                _, rem = get_remaining_minutes(db, company_id=me.company_id, location_id=loc.id)
                remaining_by_location[loc.id] = rem.remaining
            except BookingError:
                remaining_by_location[loc.id] = 0

    # Team view: hour banks table
    hour_banks = []
    if me.role == Role.TEAM:
        hour_banks = db.scalars(
            select(CompanyHourBank)
            .join(Company, Company.id == CompanyHourBank.company_id)
            .join(Location, Location.id == CompanyHourBank.location_id)
            .order_by(Company.name, Location.name)
        ).all()

        # Precompute remaining
        remaining_map: dict[int, int] = {}
        for bank in hour_banks:
            ledger_sum = db.scalar(
                select(func.coalesce(func.sum(BookingLedger.delta_minutes), 0)).where(BookingLedger.hour_bank_id == bank.id)
            )
            remaining_map[bank.id] = bank.starting_minutes + int(ledger_sum or 0)
    else:
        remaining_map = {}

    # Company name
    company_name = None
    if me.company_id:
        company_name = db.scalar(select(Company.name).where(Company.id == me.company_id))

    return templates.TemplateResponse(
        "dashboard.html",
        {
            "request": request,
            "flash": pop_flash(request),
            "me": me,
            "company_name": company_name,
            "locations": locations,
            "rooms": rooms,
            "companies": companies,
            "bookings": bookings,
            "remaining_by_location": remaining_by_location,
            "hour_banks": hour_banks,
            "remaining_map": remaining_map,
        },
    )


@app.get("/rooms/{room_id}/book", response_class=HTMLResponse)
def book_room_page(
    room_id: int,
    request: Request,
    me: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    room = db.scalar(
        select(MeetingRoom)
        .where(MeetingRoom.id == room_id, MeetingRoom.is_active.is_(True))
    )
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    location = db.scalar(select(Location).where(Location.id == room.location_id))
    companies = db.scalars(select(Company).order_by(Company.name)).all()

    company = None
    if me.company_id:
        company = db.scalar(select(Company).where(Company.id == me.company_id))

    return templates.TemplateResponse(
        "book_room.html",
        {
            "request": request,
            "flash": pop_flash(request),
            "me": me,
            "room": room,
            "location": location,
            "company": company,
            "companies": companies,
        },
    )


@app.post("/rooms/{room_id}/book")
def book_room_action(
    room_id: int,
    request: Request,
    title: str = Form(...),
    start_at: str = Form(...),
    end_at: str = Form(...),
    company_id: int | None = Form(None),
    me: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if me.role == Role.TEAM:
        if not company_id:
            flash(request, "Team booking requires selecting a company")
            return RedirectResponse(url=f"/rooms/{room_id}/book", status_code=303)
        cid = int(company_id)
    else:
        if not me.company_id:
            raise HTTPException(status_code=400, detail="User missing company")
        cid = me.company_id

    try:
        booking = create_booking(
            db,
            room_id=room_id,
            company_id=cid,
            booked_by_user_id=me.id,
            title=title,
            start_at=_dt_from_local(start_at),
            end_at=_dt_from_local(end_at),
        )
        db.commit()
        flash(request, f"Booked: #{booking.id}")
    except BookingError as e:
        db.rollback()
        flash(request, str(e))
        return RedirectResponse(url=f"/rooms/{room_id}/book", status_code=303)

    return RedirectResponse(url="/", status_code=303)


@app.post("/bookings/{booking_id}/cancel")
def cancel_booking_action(
    booking_id: int,
    request: Request,
    me: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    booking = db.scalar(select(Booking).where(Booking.id == booking_id))
    if not booking:
        flash(request, "Booking not found")
        return RedirectResponse(url="/", status_code=303)

    if me.role != Role.TEAM and booking.company_id != me.company_id:
        raise HTTPException(status_code=403, detail="Forbidden")

    try:
        cancel_booking(db, booking_id=booking_id, actor_user_id=me.id)
        db.commit()
        flash(request, f"Cancelled booking #{booking_id}")
    except BookingError as e:
        db.rollback()
        flash(request, str(e))

    return RedirectResponse(url="/", status_code=303)


@app.post("/admin/hours/adjust")
def adjust_hours(
    request: Request,
    company_id: int = Form(...),
    location_id: int = Form(...),
    delta_minutes: int = Form(...),
    me: CurrentUser = Depends(require_role(Role.TEAM)),
    db: Session = Depends(get_db),
):
    bank = db.scalar(
        select(CompanyHourBank).where(
            CompanyHourBank.company_id == company_id,
            CompanyHourBank.location_id == location_id,
        )
    )
    if not bank:
        bank = CompanyHourBank(company_id=company_id, location_id=location_id, starting_minutes=0)
        db.add(bank)
        db.flush()

    db.add(
        BookingLedger(
            hour_bank_id=bank.id,
            booking_id=None,
            delta_minutes=int(delta_minutes),
            note=f"Admin adjustment by {me.email}",
        )
    )
    db.commit()
    flash(request, "Hours adjusted")
    return RedirectResponse(url="/", status_code=303)
