import assert from 'node:assert/strict';
import { test } from 'node:test';
import { updateProblem } from '../../src/utils/updateProblem.ts';

// What GoatUpdater.java and GoatPro.cpp really send.
test('an update that stopped is explained in the player\'s language', () => {
  const said: [string, RegExp][] = [
    ['java.net.UnknownHostException: Unable to resolve host "github.com": No address associated with hostname', /Mất kết nối/],
    ['java.io.IOException: The connection was lost while downloading. Please try again.', /Mất kết nối/],
    ['java.net.SocketTimeoutException: timeout', /Mất kết nối/],
    ['network error 12007', /Mất kết nối/],
    ['java.io.IOException: write failed: ENOSPC (No space left on device)', /chỗ trống/],
    ['The download could not be saved. Is the disk full?', /chỗ trống/],
    ['java.io.IOException: SHA-256 mismatch (expected a, got b)', /bị hỏng/],
    ['cannot extract the update', /bị hỏng/],
    ['Install permission was not granted.', /cho phép/],
    ['network error 12175', /ngày giờ/],
    ['javax.net.ssl.SSLHandshakeException: Chain validation failed', /ngày giờ/],
    ["The game's folder cannot be written to. Move it out of Program Files, or download the new version by hand.", /Program Files/],
    ['', /^Không cập nhật được\.$/],
  ];
  for (const [message, vi] of said) {
    assert.match(updateProblem(message, 'vi'), vi, message);
    assert.doesNotMatch(updateProblem(message, 'en'), /[ạảấếộớừđ]/i, message);
  }
});
