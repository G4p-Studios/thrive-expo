import Foundation
import UserNotifications

/**
 Turns an encrypted push into the notification Mastodon meant to send.

 If anything goes wrong, the push is still shown with the relay's own wording,
 "You have a new notification", rather than being lost.
 */
class NotificationService: UNNotificationServiceExtension {
  private var contentHandler: ((UNNotificationContent) -> Void)?
  private var content: UNMutableNotificationContent?

  /// What Mastodon puts inside the encrypted message. It also includes the
  /// account's access token, which is deliberately not read or kept.
  private struct MastodonPush: Decodable {
    let notificationId: String
    let type: String
    let title: String
    let body: String

    private enum CodingKeys: String, CodingKey {
      case notificationId = "notification_id"
      case type = "notification_type"
      case title
      case body
    }

    init(from decoder: Decoder) throws {
      let values = try decoder.container(keyedBy: CodingKeys.self)
      // Mastodon sends the id as a number, other servers may send text.
      if let number = try? values.decode(Int64.self, forKey: .notificationId) {
        notificationId = String(number)
      } else {
        notificationId = try values.decode(String.self, forKey: .notificationId)
      }
      type = try values.decode(String.self, forKey: .type)
      title = try values.decode(String.self, forKey: .title)
      body = try values.decodeIfPresent(String.self, forKey: .body) ?? ""
    }
  }

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    guard let content = request.content.mutableCopy() as? UNMutableNotificationContent else {
      contentHandler(request.content)
      return
    }
    self.contentHandler = contentHandler
    self.content = content

    // Expo puts the relay's data under "body".
    let data = content.userInfo["body"] as? [String: Any] ?? [:]
    content.userInfo["body"] = ["source": "push"]

    if let secret = PushSecret.load() {
      if !secret.playsSound { content.sound = nil }

      if let message = WebPushMessage(data),
        let json = try? message.decrypt(privateKey: secret.privateKey, auth: secret.auth),
        let push = try? JSONDecoder().decode(MastodonPush.self, from: json) {
        content.title = push.title
        content.body = push.body
        content.userInfo["body"] = [
          "source": "push",
          "notificationId": push.notificationId,
          "notificationType": push.type
        ]
        if secret.playsSound {
          let name = push.type == "mention" ? "new_mention.wav" : "new_notification.wav"
          content.sound = UNNotificationSound(named: UNNotificationSoundName(name))
        }
      }
    }

    finish()
  }

  /// iOS calls this when time is nearly up.
  override func serviceExtensionTimeWillExpire() {
    finish()
  }

  private func finish() {
    guard let contentHandler, let content else { return }
    self.contentHandler = nil
    contentHandler(content)
  }
}
