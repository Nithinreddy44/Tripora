from fastapi import APIRouter

from app.api.v1 import (
    admin,
    ai,
    assistant,
    attractions,
    auth,
    bookings,
    community,
    countries,
    dashboard,
    destinations,
    health,
    maps,
    media,
    notifications,
    payments,
    reviews,
    saved_places,
    search,
    trips,
    trips_routes,
    users,
    weather,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(dashboard.router)
api_router.include_router(countries.router)
api_router.include_router(destinations.router)
api_router.include_router(attractions.router)
api_router.include_router(search.router)
api_router.include_router(maps.router)
api_router.include_router(trips.router)
api_router.include_router(trips_routes.trips_router)
api_router.include_router(trips_routes.days_router)
api_router.include_router(trips_routes.stops_router)
api_router.include_router(trips_routes.shared_trips_router)
api_router.include_router(trips_routes.expenses_router)
api_router.include_router(saved_places.router)
api_router.include_router(saved_places.saved_alias_router)
api_router.include_router(saved_places.collections_router)
api_router.include_router(community.router)
api_router.include_router(notifications.router)
api_router.include_router(media.router)
api_router.include_router(weather.router)
api_router.include_router(assistant.router)
api_router.include_router(ai.router)
api_router.include_router(reviews.router)
api_router.include_router(bookings.router)
api_router.include_router(payments.router)
api_router.include_router(admin.router)
