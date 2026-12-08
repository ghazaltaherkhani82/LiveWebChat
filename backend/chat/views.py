from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.utils.text import slugify
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from .models import Room, Message
from .serializers import RoomSerializer, MessageSerializer


@api_view(['POST'])
@permission_classes([AllowAny])
def register_view(request):
    username = request.data.get('username', '').strip()
    password = request.data.get('password', '').strip()

    if not username or not password:
        return Response({'error': 'نام کاربری و رمز عبور الزامی است.'}, status=status.HTTP_400_BAD_REQUEST)

    if User.objects.filter(username=username).exists():
        return Response({'error': 'این نام کاربری قبلاً ثبت شده است.'}, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.create_user(username=username, password=password)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({'token': token.key, 'username': user.username}, status=status.HTTP_201_CREATED)


@api_view(['POST'])
@permission_classes([AllowAny])
def login_view(request):
    username = request.data.get('username', '').strip()
    password = request.data.get('password', '').strip()

    user = authenticate(username=username, password=password)
    if not user:
        return Response({'error': 'نام کاربری یا رمز عبور اشتباه است.'}, status=status.HTTP_401_UNAUTHORIZED)

    token, _ = Token.objects.get_or_create(user=user)
    return Response({'token': token.key, 'username': user.username})


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def rooms_view(request):
    if request.method == 'GET':
        if not Room.objects.exists():
            Room.objects.create(name='General', slug='general')
        rooms = Room.objects.all().order_by('created_at')
        serializer = RoomSerializer(rooms, many=True)
        return Response(serializer.data)

    name = request.data.get('name', '').strip()
    if not name:
        return Response({'error': 'نام اتاق الزامی است.'}, status=status.HTTP_400_BAD_REQUEST)

    slug = slugify(name, allow_unicode=True)
    if not slug:
        slug = f"room-{Room.objects.count() + 1}"

    if Room.objects.filter(slug=slug).exists():
        return Response({'error': 'اتاقی با این نام وجود دارد.'}, status=status.HTTP_400_BAD_REQUEST)

    room = Room.objects.create(name=name, slug=slug)
    serializer = RoomSerializer(room)
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def room_messages_view(request, room_slug):
    try:
        room = Room.objects.get(slug=room_slug)
    except Room.DoesNotExist:
        return Response({'error': 'اتاق پیدا نشد.'}, status=status.HTTP_404_NOT_FOUND)

    messages = room.messages.all()
    serializer = MessageSerializer(messages, many=True)
    return Response(serializer.data)
