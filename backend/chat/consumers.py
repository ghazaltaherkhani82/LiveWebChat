import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth.models import User
from .models import Room, Message, UserProfile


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
        action = data.get('action', 'send')
        username = data.get('username')

        if not username:
            return

        if action == 'send':
            message_content = data.get('message', '').strip()
            if not message_content:
                return
            saved_msg = await self.save_message(username, self.room_slug, message_content)
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'chat_event',
                    'action': 'send',
                    'message_obj': saved_msg,
                }
            )

        elif action == 'edit':
            message_id = data.get('message_id')
            new_content = data.get('message', '').strip()
            if not message_id or not new_content:
                return
            updated_msg = await self.edit_message(username, message_id, new_content)
            if updated_msg:
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        'type': 'chat_event',
                        'action': 'edit',
                        'message_obj': updated_msg,
                    }
                )

        elif action == 'delete':
            message_id = data.get('message_id')
            if not message_id:
                return
            deleted_id = await self.delete_message(username, message_id)
            if deleted_id:
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        'type': 'chat_event',
                        'action': 'delete',
                        'message_id': deleted_id,
                    }
                )

    async def chat_event(self, event):
        await self.send(text_data=json.dumps(event))

    @database_sync_to_async
    def save_message(self, username, room_slug, content):
        user = User.objects.get(username=username)
        profile, _ = UserProfile.objects.get_or_create(user=user, defaults={'display_name': user.username})
        room, _ = Room.objects.get_or_create(
            slug=room_slug,
            defaults={'name': room_slug.replace('-', ' ').title()}
        )
        msg = Message.objects.create(room=room, sender=user, content=content)
        return {
            'id': msg.id,
            'content': msg.content,
            'sender': msg.sender.username,
            'sender_display_name': profile.display_name or user.username,
            'sender_avatar_color': profile.avatar_color,
            'sender_avatar_data': profile.avatar_data,
            'is_edited': msg.is_edited,
            'timestamp': msg.timestamp.strftime('%H:%M'),
        }

    @database_sync_to_async
    def edit_message(self, username, message_id, new_content):
        try:
            msg = Message.objects.get(id=message_id, sender__username=username)
            msg.content = new_content
            msg.is_edited = True
            msg.save()
            return {
                'id': msg.id,
                'content': msg.content,
                'is_edited': True,
            }
        except Message.DoesNotExist:
            return None

    @database_sync_to_async
    def delete_message(self, username, message_id):
        try:
            msg = Message.objects.get(id=message_id, sender__username=username)
            msg_id = msg.id
            msg.delete()
            return msg_id
        except Message.DoesNotExist:
            return None