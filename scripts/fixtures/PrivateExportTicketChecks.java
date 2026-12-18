package com.PlushLife;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicInteger;

public final class PrivateExportTicketChecks {
    private static void require(boolean okay, String name) {
        if (!okay) throw new AssertionError(name);
    }

    public static void main(String[] args) throws Exception {
        PrivateExportTicket<String> ticket = new PrivateExportTicket<>();
        require(ticket.begin("first", 0), "can start the first picker");
        require(ticket.background() == null && ticket.mayLaunch("first"), "chooser may background Activity");
        require(!ticket.begin("second", 1), "no concurrent picker");
        require(ticket.cancel("first") == null, "no bytes or destination to interrupt while choosing");
        require(!ticket.picked("first", "late-destination", 2), "cancellation invalidates even a late successful result");
        require(ticket.claim("first", 3, () -> {}) == null, "cancelled picker cannot write");

        require(ticket.begin("second", 10), "new chooser after previous result");
        require(!ticket.picked("first", "foreign-destination", 12), "previous chooser cannot provide a new destination");
        require(ticket.picked("second", "contents", 14), "current picker issues memory-only destination");
        require(ticket.claim("first", 15, null) == null, "wrong request cannot claim destination");
        var lease = ticket.claim("second", 16, null);
        require(lease != null && lease.destination.equals("contents"), "correct request claims writer");
        require(ticket.claim("second", 17, null) == null, "destination is one-use");
        byte[] payload = "synthetic export 🧸".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        var file = new ByteArrayOutputStream();
        PrivateExportTicket.write(lease, payload, destination -> file);
        require(Arrays.equals(file.toByteArray(), payload) && ticket.finish(lease), "reported success only after stream writes exact bytes and ends");

        require(ticket.begin("timeout", 100), "new choice");
        require(ticket.picked("timeout", "old-uri", 101), "gets destination");
        require(ticket.claim("timeout", 101+PrivateExportTicket.DESTINATION_TTL_MS, null) == null, "expired destination no longer writes");

        AtomicInteger interrupts = new AtomicInteger();
        require(ticket.begin("race", 200), "new choice after expiry");
        require(ticket.picked("race", "stream", 202), "gets destination");
        var race = ticket.claim("race", 203, interrupts::incrementAndGet);
        AtomicInteger written = new AtomicInteger();
        try {
            PrivateExportTicket.write(race, new byte[65_536], dest -> new OutputStream() {
                @Override public void write(int value) { throw new AssertionError("streaming only"); }
                @Override public void write(byte[] bytes, int at, int length) {
                    written.incrementAndGet();
                    ticket.cancel("race").run();
                }
            });
            throw new AssertionError("cancelled save cannot be treated as complete");
        } catch (IOException expected) {
            require(written.get()==1 && interrupts.get()==1 && !ticket.finish(race), "abort stops the next chunk and fails closed");
        }

        require(ticket.begin("provider", 300), "new choice after cancellation");
        require(ticket.picked("provider", "stream", 301), "provider receives destination");
        var provider = ticket.claim("provider", 302, null);
        try {
            PrivateExportTicket.write(provider, payload, dest -> new ByteArrayOutputStream() {
                @Override public void close() throws IOException { throw new IOException("synthetic provider failed to close"); }
            });
            throw new AssertionError("provider close failure cannot be reported as a saved file");
        } catch (IOException expected) {
            require(ticket.finish(provider), "caller clears ticket even when provider failed; failure stays explicit");
        }

        require(ticket.begin("recreate", 400), "another choice");
        require(ticket.picked("recreate", "previous-app", 401), "choice memory exists");
        ticket.destroy();
        require(ticket.claim("recreate", 402, null)==null, "process destruction cannot reuse destination");
        System.out.println("Android ticket tests passed: cancellation, expiry, stale choice, one-use, exact bytes, partial provider error, and recreation. No real Android provider used.");
    }
}
