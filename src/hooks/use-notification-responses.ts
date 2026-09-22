import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import {
  ACTION_DONE,
  ACTION_NOTE,
  ACTION_OPEN,
  ACTION_SNOOZE,
  type ReminderNotificationData,
} from '@/core/notifications';
import { useActions, useStore } from '@/core/store';
import { addMinutes } from '@/core/util/time';

/**
 * Turns notification button taps into real state changes.
 *
 * Done, Snooze and the quick note all run without opening the app; only Open
 * and a tap on the banner itself navigate.
 */
export function useNotificationResponses() {
  const { state } = useStore();
  const actions = useActions();
  // The listener is registered once for the life of the app; these mirrors let
  // it read current state without tearing down the subscription on every change.
  const stateRef = useRef(state);
  const actionsRef = useRef(actions);
  useEffect(() => {
    stateRef.current = state;
    actionsRef.current = actions;
  }, [state, actions]);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as
        Partial<ReminderNotificationData> | undefined;
      const reminderId = data?.reminderId;
      if (!reminderId) return;

      const reminder = stateRef.current.reminders.find((item) => item.id === reminderId);
      const snoozeMinutes = stateRef.current.settings.defaultSnoozeOptions[0]?.minutes ?? 10;

      switch (response.actionIdentifier) {
        case ACTION_DONE:
          void actionsRef.current.completeReminder(reminderId);
          break;

        case ACTION_SNOOZE:
          void actionsRef.current.snoozeReminder(
            reminderId,
            addMinutes(new Date(), snoozeMinutes > 0 ? snoozeMinutes : 10),
          );
          break;

        case ACTION_NOTE: {
          // Appends to the reminder's context note rather than replacing it, so
          // a second thought never overwrites the first.
          const text = response.userText?.trim();
          if (!text || !reminder) break;
          const existing = reminder.context.note;
          void actionsRef.current.saveReminder({
            ...reminder,
            context: {
              ...reminder.context,
              note: existing ? `${existing}\n${text}` : text,
            },
          });
          break;
        }

        case ACTION_OPEN:
        case Notifications.DEFAULT_ACTION_IDENTIFIER:
        default:
          router.push({ pathname: '/reminder/[id]', params: { id: reminderId } });
          break;
      }
    });

    return () => subscription.remove();
  }, []);
}
