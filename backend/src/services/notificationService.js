const notificationModel = require('../models/notificationModel');

let ioInstance = null;

function attachSocketIO(io) {
  ioInstance = io;
}

function emitWorkflowUpdate(payload) {
  if (ioInstance) {
    ioInstance.emit('workflow:updated', payload);
  }
}

async function sendNotification(connection, data) {
  const id = await notificationModel.create(connection, data);
  if (ioInstance) {
    ioInstance.emit('notification:new', {
      id,
      recipient_id: data.recipient_id,
      request_id: data.request_id,
      notification_title: data.notification_title,
      notification_message: data.notification_message,
      notification_type: data.notification_type,
    });
  }
  return id;
}

module.exports = {
  attachSocketIO,
  emitWorkflowUpdate,
  sendNotification,
};
