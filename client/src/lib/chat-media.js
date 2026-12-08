const rasterTypes = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"]);

export function isChatPhoto(message) {
  return message.messageType === "file" && !message.deletedAt && (message.attachmentId
    ? rasterTypes.has(message.mimeType)
    : /\.(png|jpe?g|gif|webp|avif|bmp|svg)(?:[?#]|$)/i.test(message.fileUrl ?? ""));
}

const emoji = /^(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*(?:\u200D\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*)*(?:[\u{E0020}-\u{E007E}]+\u{E007F})?)$/u;
export const isSingleEmoji = text => emoji.test(text?.trim() ?? "");

export function groupChatMessages(messages) {
  const groups = [];
  for (const message of messages) {
    const previous = groups.at(-1);
    const first = previous?.[0];
    if (message.albumId && first?.albumId === message.albumId && isChatPhoto(first) && isChatPhoto(message)
      && (first.sender?._id ?? first.sender) === (message.sender?._id ?? message.sender)) {
      previous.push(message);
    } else {
      groups.push([message]);
    }
  }
  return groups;
}
