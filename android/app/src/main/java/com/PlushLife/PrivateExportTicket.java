package com.PlushLife;

import java.io.IOException;
import java.io.InterruptedIOException;
import java.io.OutputStream;

// Process-local and one-use. No bytes, account metadata, or URI are persisted.
final class PrivateExportTicket<T> {
    static final long DESTINATION_TTL_MS = 45_000;
    interface Open<T> { OutputStream create(T destination) throws IOException; }

    static final class Lease<T> {
        final T destination;
        final Runnable interrupt;
        volatile boolean revoked;

        Lease(T destination, Runnable interrupt) {
            this.destination = destination;
            this.interrupt = interrupt;
        }
    }

    private String requestId;
    private boolean choosing;
    private boolean ignoredPicker;
    private T destination;
    private long deadline;
    private Lease<T> writing;

    synchronized boolean begin(String id, long now) {
        if (choosing || writing != null || (destination != null && now < deadline)) return false;
        clear();
        requestId = id;
        choosing = true;
        return true;
    }

    synchronized boolean mayLaunch(String id) {
        return matches(id) && choosing && !ignoredPicker;
    }

    synchronized boolean picked(String id, T value, long now) {
        if (!matches(id) || !choosing) return false;
        choosing = false;
        if (ignoredPicker || value == null) {
            clear();
            return false;
        }
        destination = value;
        deadline = now + DESTINATION_TTL_MS;
        return true;
    }

    synchronized Lease<T> claim(String id, long now, Runnable interrupt) {
        if (!matches(id) || choosing || writing != null || destination == null) return null;
        if (now >= deadline) { clear(); return null; }
        writing = new Lease<>(destination, interrupt);
        destination = null; // Claim consumes the picker destination even if the provider fails.
        return writing;
    }

    synchronized Runnable cancel(String id) {
        if (!matches(id)) return null;
        if (choosing) {
            // Keep this slot until the Android picker actually returns. Never assign
            // a late result to the next requester or open an empty document for it.
            ignoredPicker = true;
            return null;
        }
        if (writing != null) {
            if (writing.revoked) return null;
            writing.revoked = true;
            return writing.interrupt;
        }
        clear();
        return null;
    }

    synchronized Runnable background() {
        // The system picker legitimately backgrounds MainActivity.
        return choosing ? null : cancel(requestId);
    }

    synchronized Runnable destroy() {
        Runnable result = cancel(requestId);
        clear();
        return result;
    }

    synchronized boolean finish(Lease<T> lease) {
        if (writing != lease) return false;
        boolean unrevoked = !lease.revoked;
        clear();
        return unrevoked;
    }

    private boolean matches(String id) { return id != null && id.equals(requestId); }

    private void clear() {
        requestId = null;
        choosing = false;
        ignoredPicker = false;
        destination = null;
        deadline = 0;
        writing = null;
    }

    static <T> void write(Lease<T> lease, byte[] bytes, Open<T> open) throws IOException {
        check(lease);
        try (OutputStream output = open.create(lease.destination)) {
            if (output == null) throw new IOException("unavailable");
            for (int at = 0; at < bytes.length; at += 16 * 1024) {
                check(lease);
                output.write(bytes, at, Math.min(bytes.length - at, 16 * 1024));
            }
            check(lease);
            output.flush();
        }
        check(lease);
    }

    private static void check(Lease<?> lease) throws InterruptedIOException {
        if (lease.revoked || Thread.currentThread().isInterrupted()) throw new InterruptedIOException("cancelled");
    }
}
