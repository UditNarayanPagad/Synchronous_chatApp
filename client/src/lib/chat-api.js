import { apiClient } from "./api-client";

export const chatApi = {
  get: (url, params) => apiClient.get(url, { params, withCredentials: true }),
  post: (url, body, options) => apiClient.post(url, body, { ...options, withCredentials: true }),
  patch: (url, body) => apiClient.patch(url, body, { withCredentials: true }),
};

export function getHistory(type, id, options) {
  return type === "contact"
    ? chatApi.post("/api/messages/getMessages", { id, ...options })
    : chatApi.get(`/api/channel/getChannelMessages/${id}`, options);
}

export const idOf = (value) => value?._id ?? value;
export const chatKey = (type, id) => `${type}:${id}`;

export function messageKey(message, user) {
  return message.channelId
    ? chatKey("channel", message.channelId)
    : chatKey("contact", idOf(message.sender) === user ? idOf(message.recipient) : idOf(message.sender));
}

export function mergeMessages(current, incoming) {
  return [...new Map([...current, ...incoming].map(message => [message._id, message])).values()]
    .sort((a, b) => a.timeStamp.localeCompare(b.timeStamp) || a._id.localeCompare(b._id));
}
