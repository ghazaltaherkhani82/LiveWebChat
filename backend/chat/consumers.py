import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth.models import User
from .models import Room, Message


class ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.room_slug = self.scope['url_route']['kwargs']['room_slug']
        self.room_group_name = f'chat_{self.room_slug}'

        await self.channel_layer.group_add(
            self.room_group_name,
            self.channel_name
        )
        await self.accept()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(
            self.room_group_name,
            self.channel_name
        )

    async def receive(self, text_data):
        data = json.loads(text_data)
        message_content = data.get('message', '').strip()
        username = data.get('username')

        if not message_content or not username:
            return

        saved_msg = await self.save_message(username, self.room_slug, message_content)

        await self.channel_layer.group_send(
            self.room_group_name,
            {
                'type': 'chat_message',
                'message': saved_msg['content'],
                'sender': saved_msg['sender'],
                'timestamp': saved_msg['timestamp'],
            }
        )

    async def chat_message(self, event):
        await self.send(text_data=json.dumps({
            'message': event['message'],
            'sender': event['sender'],
            'timestamp': event['timestamp'],
        }))

    @database_sync_to_async
    def save_message(self, username, room_slug, content):
        user = User.objects.get(username=username)
        room, _ = Room.objects.get_or_create(
            slug=room_slug,
            defaults={'name': room_slug.replace('-', ' ').title()}
        )
        msg = Message.objects.create(room=room, sender=user, content=content)
        return {
            'content': msg.content,
            'sender': msg.sender.username,
            'timestamp': msg.timestamp.strftime('%H:%M'),
        }
    