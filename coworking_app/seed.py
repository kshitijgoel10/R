from __future__ import annotations

from sqlalchemy import select

from coworking_app.auth import hash_password
from coworking_app.db import engine, session_scope
from coworking_app.models import (
    Base,
    Company,
    CompanyHourBank,
    Location,
    MeetingRoom,
    Role,
    User,
)


def reset_db() -> None:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def seed() -> None:
    with session_scope() as db:
        # Locations
        loc_a = Location(name="Downtown")
        loc_b = Location(name="Uptown")
        db.add_all([loc_a, loc_b])
        db.flush()

        # Rooms (2 per location)
        rooms = [
            MeetingRoom(location_id=loc_a.id, name="Orchid", capacity=6),
            MeetingRoom(location_id=loc_a.id, name="Cedar", capacity=10),
            MeetingRoom(location_id=loc_b.id, name="Juniper", capacity=6),
            MeetingRoom(location_id=loc_b.id, name="Maple", capacity=10),
        ]
        db.add_all(rooms)

        # Companies
        acme = Company(name="Acme Inc")
        globex = Company(name="Globex Corp")
        db.add_all([acme, globex])
        db.flush()

        # Dedicated hours (in minutes) per company per location
        # Acme: 10h Downtown, 5h Uptown. Globex: 8h Downtown, 8h Uptown
        banks = [
            CompanyHourBank(company_id=acme.id, location_id=loc_a.id, starting_minutes=10 * 60),
            CompanyHourBank(company_id=acme.id, location_id=loc_b.id, starting_minutes=5 * 60),
            CompanyHourBank(company_id=globex.id, location_id=loc_a.id, starting_minutes=8 * 60),
            CompanyHourBank(company_id=globex.id, location_id=loc_b.id, starting_minutes=8 * 60),
        ]
        db.add_all(banks)

        # Users
        team = User(
            email="team@coworking.local",
            password_hash=hash_password("teampass"),
            role=Role.TEAM,
            company_id=None,
        )
        acme_admin = User(
            email="admin@acme.local",
            password_hash=hash_password("acmepass"),
            role=Role.COMPANY_ADMIN,
            company_id=acme.id,
        )
        acme_emp = User(
            email="employee@acme.local",
            password_hash=hash_password("emppass"),
            role=Role.EMPLOYEE,
            company_id=acme.id,
        )
        globex_admin = User(
            email="admin@globex.local",
            password_hash=hash_password("globexpass"),
            role=Role.COMPANY_ADMIN,
            company_id=globex.id,
        )
        db.add_all([team, acme_admin, acme_emp, globex_admin])


if __name__ == "__main__":
    reset_db()
    seed()
    print("Seeded. Logins: team@coworking.local/teampass, admin@acme.local/acmepass, employee@acme.local/emppass")
