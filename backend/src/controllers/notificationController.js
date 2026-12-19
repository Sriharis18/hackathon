const notificationModel = require('../models/notificationModel');
const { success } = require('../utils/responseHandler');

async function listNotifications(req, res, next) {
  try {
    const isAdmin = ['super_admin', 'company_admin'].includes(req.user.role_name);
    const items = await notificationModel.findForUser(req.user.id, isAdmin);
    return success(res, items);
  } catch (err) {
    return next(err);
  }
}

async function unreadCount(req, res, next) {
  try {
    const count = await notificationModel.countUnread(req.user.id);
    return success(res, { unreadCount: count });
  } catch (err) {
    return next(err);
  }
}

async function markAsRead(req, res, next) {
  try {
    const isAdmin = ['super_admin', 'company_admin'].includes(req.user.role_name);
    await notificationModel.markRead(req.params.id, req.user.id, isAdmin);
    return success(res, { read: true }, 'Notification marked as read');
  } catch (err) {
    return next(err);
  }
}

async function markAllAsRead(req, res, next) {
  try {
    await notificationModel.markAllRead(req.user.id);
    return success(res, { readAll: true }, 'All notifications marked as read');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listNotifications,
  unreadCount,
  markAsRead,
  markAllAsRead,
};
