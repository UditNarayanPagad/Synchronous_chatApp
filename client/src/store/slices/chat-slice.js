import { chatApi, chatKey, idOf, mergeMessages, messageKey } from "@/lib/chat-api";
import { GET_CONTACTS_FOR_DM, GET_USERS_CHANNEL } from "@/utils/constants";

export const createChatSlice = (set, get) => ({
  selectedChatType: undefined,
  selectedChatData: undefined,
  selectedChatMessages: [],
  directMesagesContacts: [],
  channels: [],
  unread: {},
  pending: {},
  readThrough: {},
  deliveries: {},
  reply: null,
  fileUploading: false,
  fileDownloading: false,
  fileUploadProgress: 0,
  fileDownloadProgress: 0,
  addChannel: (channel) => set(state => ({
    channels: [channel, ...state.channels.filter(item => item._id !== channel._id)],
  })),
  setChannels: (channels) => set({ channels }),
  setFileUploading: (fileUploading) => set({ fileUploading }),
  setFileDownloading: (fileDownloading) => set({ fileDownloading }),
  setFileUploadProgress: (fileUploadProgress) => set({ fileUploadProgress }),
  setFileDownloadProgress: (fileDownloadProgress) => set({ fileDownloadProgress }),
  setSelectedChatMessages: (selectedChatMessages) => set({ selectedChatMessages }),
  setSelectedChatType: (selectedChatType) => set({ selectedChatType, reply: null }),
  setSelectedChatData: (selectedChatData) => set(state => ({
    selectedChatData, reply: null,
    ...(state.selectedChatData?._id !== selectedChatData?._id ? { selectedChatMessages: [], deliveries: {} } : {}),
  })),
  setDirectMesagesContacts: (directMesagesContacts) => set({ directMesagesContacts }),
  setReply: (reply) => set({ reply }),
  closeChat: () => set({
    selectedChatData: undefined,
    selectedChatType: undefined,
    selectedChatMessages: [],
    reply: null,
  }),
  getContacts: async () => {
    const { data } = await chatApi.get(GET_CONTACTS_FOR_DM);
    set({ directMesagesContacts: data.contacts });
  },
  getChannels: async () => {
    const { data } = await chatApi.get(GET_USERS_CHANNEL);
    const { selectedChatType, selectedChatData, closeChat } = get();
    if (selectedChatType === "channel" && !data.channels.some(channel => channel._id === selectedChatData?._id)) {
      closeChat();
    }
    set({ channels: data.channels });
  },
  getUnread: async () => {
    const { data } = await chatApi.get("/api/messages/unread");
    set({ unread: data.unread });
  },
  setReadThrough: (peer, cursor) => set(state => {
    if (!cursor) return {};
    const previous = state.readThrough[peer];
    if (previous && (previous.at > cursor.at || previous.at === cursor.at && previous.id >= cursor.id)) return {};
    return { readThrough: { ...state.readThrough, [peer]: cursor } };
  }),
  setDelivered: ({ peer, ids, deliveredAt }) => set(state => {
    if (state.selectedChatType !== "contact" || state.selectedChatData?._id !== peer) return {};
    const deliveries = { ...state.deliveries };
    for (const id of ids) deliveries[id] = deliveredAt;
    return { deliveries };
  }),
  putPending: (item) => set(state => ({ pending: { ...state.pending, [item.payload.clientId]: item } })),
  clearPending: (id) => set(state => {
    const pending = { ...state.pending };
    delete pending[id];
    return { pending };
  }),
  receiveMessage: (message, update = false) => set(state => {
    const user = state.userInfo?.id;
    if (!user) return {};
    const key = messageKey(message, user);
    const current = chatKey(state.selectedChatType, state.selectedChatData?._id);
    const next = {};
    if (key === current && (!update || state.selectedChatMessages.some(item => item._id === message._id))) {
      next.selectedChatMessages = mergeMessages(state.selectedChatMessages, [message]);
    }
    if (!update && !message.channelId) {
      const peer = idOf(message.sender) === user ? message.recipient : message.sender;
      if (peer?._id) {
        next.directMesagesContacts = [peer, ...state.directMesagesContacts.filter(item => item._id !== peer._id)];
      }
    }
    return next;
  }),
  clearChatSession: () => set({
    selectedChatType: undefined, selectedChatData: undefined, selectedChatMessages: [],
    channels: [], directMesagesContacts: [], unread: {}, pending: {}, readThrough: {}, deliveries: {}, reply: null,
  }),
});
