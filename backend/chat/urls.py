from django.urls import path
from . import views

urlpatterns = [
    path('register/', views.register_view, name='register'),
    path('login/', views.login_view, name='login'),
    path('rooms/', views.rooms_view, name='rooms'),
    path('rooms/<slug:room_slug>/messages/', views.room_messages_view, name='room_messages'),
]
