import uuid
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.db.models import Q
from django.utils.text import slugify
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from .models import Room, Message, UserProfile
from .serializers import RoomSerializer, MessageSerializer, UserSerializer, UserProfileSerializer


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
    profile, _ = UserProfile.objects.get_or_create(user=user, defaults={'display_name': username})
    token, _ = Token.objects.get_or_create(user=user)
    return Response({
        'token': token.key,
        'username': user.username,
        'profile': UserProfileSerializer(profile).data
    }, status=status.HTTP_201_CREATED)


@api_view(['POST'])
@permission_classes([AllowAny])
def login_view(request):
    username = request.data.get('username', '').strip()
    password = request.data.get('password', '').strip()

    user = authenticate(username=username, password=password)
    if not user:
        return Response({'error': 'نام کاربری یا رمز عبور اشتباه است.'}, status=status.HTTP_401_UNAUTHORIZED)

    profile, _ = UserProfile.objects.get_or_create(user=user, defaults={'display_name': user.username})
    token, _ = Token.objects.get_or_create(user=user)
    return Response({
        'token': token.key,
        'username': user.username,
        'profile': UserProfileSerializer(profile).data
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def users_list_view(request):
    users = User.objects.all().order_by('username')
    serializer = UserSerializer(users, many=True)
    return Response(serializer.data)


@api_view(['GET', 'PUT'])
@permission_classes([IsAuthenticated])
def profile_view(request):
    profile, _ = UserProfile.objects.get_or_create(
        user=request.user,
        defaults={'display_name': request.user.username}
    )
    if request.method == 'GET':
        return Response(UserProfileSerializer(profile).data)

    display_name = request.data.get('display_name', profile.display_name).strip()
    bio = request.data.get('bio', profile.bio).strip()
    avatar_color = request.data.get('avatar_color', profile.avatar_color).strip()
    avatar_data = request.data.get('avatar_data', profile.avatar_data)

    profile.display_name = display_name or request.user.username
    profile.bio = bio
    profile.avatar_color = avatar_color
    profile.avatar_data = avatar_data
    profile.save()
    return Response(UserProfileSerializer(profile).data)


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def rooms_view(request):
    if not Room.objects.filter(slug='general').exists():
        Room.objects.create(
            name='General',
            slug='general',
            description='اتاق گفتگوی عمومی همه کاربران',
            is_private=False
        )

    if request.method == 'GET':
        rooms = Room.objects.filter(
            Q(is_private=False) | Q(members=request.user) | Q(created_by=request.user)
        ).distinct().order_by('created_at')
        serializer = RoomSerializer(rooms, many=True)
        return Response(serializer.data)

    name = request.data.get('name', '').strip()
    description = request.data.get('description', '').strip()
    avatar_color = request.data.get('avatar_color', '#4f46e5').strip()
    avatar_data = request.data.get('avatar_data', '')
    member_ids = request.data.get('member_ids', [])
    is_private = bool(request.data.get('is_private', False))

    if not name:
        return Response({'error': 'نام اتاق الزامی است.'}, status=status.HTTP_400_BAD_REQUEST)

    ascii_slug = slugify(name, allow_unicode=False)
    short_id = uuid.uuid4().hex[:8]
    slug = f"{ascii_slug}-{short_id}" if ascii_slug else f"room-{short_id}"

    room = Room.objects.create(
        name=name,
        slug=slug,
        description=description,
        avatar_color=avatar_color,
        avatar_data=avatar_data,
        is_private=is_private,
        created_by=request.user
    )

    room.members.add(request.user)
    if isinstance(member_ids, list) and member_ids:
        selected_users = User.objects.filter(id__in=member_ids)
        room.members.add(*selected_users)

    serializer = RoomSerializer(room)
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(['PUT'])
@permission_classes([IsAuthenticated])
def room_detail_view(request, room_slug):
    try:
        room = Room.objects.get(slug=room_slug)
    except Room.DoesNotExist:
        return Response({'error': 'اتاق پیدا نشد.'}, status=status.HTTP_404_NOT_FOUND)

    if room.is_private and request.user not in room.members.all() and room.created_by != request.user:
        return Response({'error': 'شما دسترسی ویرایش این اتاق را ندارید.'}, status=status.HTTP_403_FORBIDDEN)

    name = request.data.get('name', room.name).strip()
    if name:
        room.name = name
    room.description = request.data.get('description', room.description).strip()
    room.avatar_color = request.data.get('avatar_color', room.avatar_color).strip()
    room.avatar_data = request.data.get('avatar_data', room.avatar_data)
    room.save()

    return Response(RoomSerializer(room).data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def room_messages_view(request, room_slug):
    try:
        room = Room.objects.get(slug=room_slug)
    except Room.DoesNotExist:
        return Response({'error': 'اتاق پیدا نشد.'}, status=status.HTTP_404_NOT_FOUND)

    if room.is_private and request.user not in room.members.all() and room.created_by != request.user:
        return Response({'error': 'شما عضو این اتاق نیستید.'}, status=status.HTTP_403_FORBIDDEN)

    messages = room.messages.all()
    serializer = MessageSerializer(messages, many=True)
    return Response(serializer.data)
