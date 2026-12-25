package io.github.edo9300.edopro;

import android.app.Service;
import android.content.Intent;
import android.os.Binder;
import android.os.IBinder;

/**
 * Does nothing itself: it lives in the lobby's process and the duel (a process of its own) binds to it.
 * Without that bond Android sees the lobby as an app nobody looks at and may end it when memory is short;
 * the duel then has nobody to tell its result to, and a win brings neither DP nor rank points.
 */
public class LobbyKeeper extends Service {
	private final IBinder binder = new Binder();

	@Override
	public IBinder onBind(Intent intent) {
		return binder;
	}
}
