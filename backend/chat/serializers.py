from rest_framework import serializers
from django.contrib.auth.models import User
from .models import Room, Message, UserProfile


class UserProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    id = serializers.IntegerField(source='user.id', read_only=True)

    class Meta:
        model = UserProfile
        fields = ['id', 'username', 'display_name', 'bio', 'avatar_color', 'avatar_data']


class UserSerializer(serializers.ModelSerializer):
    display_name = serializers.SerializerMethodField()
    bio = serializers.SerializerMethodField()
    avatar_color = serializers.SerializerMethodField()
    avatar_data = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'display_name', 'bio', 'avatar_color', 'avatar_data']

    def get_display_name(self, obj):
        profile, _ = UserProfile.objects.get_or_create(user=obj, defaults={'display_name': obj.username})
        return profile.display_name or obj.username

    def get_bio(self, obj):
        profile, _ = UserProfile.objects.get_or_create(user=obj)
        return profile.bio

    def get_avatar_color(self, obj):
        profile, _ = UserProfile.objects.get_or_create(user=obj)
        return profile.avatar_color

    def get_avatar_data(self, obj):
        profile, _ = UserProfile.objects.get_or_create(user=obj)
        return profile.avatar_data


class RoomSerializer(serializers.ModelSerializer):
    members = UserSerializer(many=True, read_only=True)
    created_by = serializers.CharField(source='created_by.username', read_only=True)

    class Meta:
        model = Room
        fields = [
            'id', 'name', 'slug', 'description',
            'avatar_color', 'avatar_data',
            'is_private', 'created_by', 'members', 'created_at'
        ]


class MessageSerializer(serializers.ModelSerializer):
    sender = serializers.CharField(source='sender.username', read_only=True)
    sender_display_name = serializers.SerializerMethodField()
    sender_avatar_color = serializers.SerializerMethodField()
    sender_avatar_data = serializers.SerializerMethodField()
    timestamp = serializers.DateTimeField(format='%H:%M', read_only=True)

    class Meta:
        model = Message
        fields = [
            'id', 'sender', 'sender_display_name',
            'sender_avatar_color', 'sender_avatar_data',
            'content', 'is_edited', 'timestamp'
        ]

    def get_sender_display_name(self, obj):
        profile, _ = UserProfile.objects.get_or_create(user=obj.sender, defaults={'display_name': obj.sender.username})
        return profile.display_name or obj.sender.username

    def get_sender_avatar_color(self, obj):
        profile, _ = UserProfile.objects.get_or_create(user=obj.sender)
        return profile.avatar_color

    def get_sender_avatar_data(self, obj):
        profile, _ = UserProfile.objects.get_or_create(user=obj.sender)
        return profile.avatar_data