import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {notificationPreferences} from './notificationSchedule.js';
import {useStudyNotifications} from './useStudyNotifications.js';

test('notification preferences fall back to defaults before the account loads', () => {
  function SignedOutApp() {
    const {preferences} = useStudyNotifications({uid:undefined, ready:false});
    assert.deepEqual(preferences, notificationPreferences());
    return null;
  }

  renderToStaticMarkup(createElement(SignedOutApp));
});
