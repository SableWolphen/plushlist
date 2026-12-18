package com.PlushLife;

import android.content.Intent;
import android.net.Uri;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

// Google Play Billing for PlushLife Plus.
//
// This plugin only talks to Google Play on the device. It never decides that
// someone has Plus: every purchase token it returns goes to the
// verify-play-subscription server function, which checks it with Google and
// acknowledges it. The plugin deliberately does not acknowledge purchases
// itself, so a purchase the server never confirmed is refunded by Google.
//
// Nothing calls this while PlushLife Plus buying is switched off in the web
// app (PLUSH_GOLD_BILLING_ENABLED / PLUS_BILLING_ENABLED).
@CapacitorPlugin(name = "PlushBilling")
public class PlushBillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private BillingClient billingClient;
    private PluginCall pendingPurchaseCall;

    private BillingClient client() {
        if (billingClient == null) {
            billingClient = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
        }
        return billingClient;
    }

    private interface Ready { void run(); }

    private void whenConnected(PluginCall call, Ready next) {
        BillingClient bc = client();
        if (bc.isReady()) {
            next.run();
            return;
        }
        bc.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    next.run();
                } else {
                    call.reject("Google Play billing is not available right now.", String.valueOf(result.getResponseCode()));
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                // The next call reconnects.
            }
        });
    }

    private static boolean isSafeId(String value) {
        return value != null && value.matches("[a-z0-9][a-z0-9._\\-]{0,99}");
    }

    private void queryProduct(PluginCall call, String productId, ProductReady next) {
        List<QueryProductDetailsParams.Product> products = new ArrayList<>();
        products.add(QueryProductDetailsParams.Product.newBuilder()
            .setProductId(productId)
            .setProductType(BillingClient.ProductType.SUBS)
            .build());
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder().setProductList(products).build();
        client().queryProductDetailsAsync(params, (billingResult, queryResult) -> {
            List<ProductDetails> list = queryResult == null ? null : queryResult.getProductDetailsList();
            if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK || list == null || list.isEmpty()) {
                call.reject("PlushLife Plus isn't available in Google Play yet.");
                return;
            }
            next.run(list.get(0));
        });
    }

    private interface ProductReady { void run(ProductDetails details); }

    @PluginMethod
    public void getProducts(PluginCall call) {
        String productId = call.getString("productId");
        if (!isSafeId(productId)) {
            call.reject("Unknown product.");
            return;
        }
        whenConnected(call, () -> queryProduct(call, productId, details -> {
            JSArray plans = new JSArray();
            List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
            if (offers != null) {
                for (ProductDetails.SubscriptionOfferDetails offer : offers) {
                    JSObject plan = new JSObject();
                    plan.put("basePlanId", offer.getBasePlanId());
                    plan.put("offerId", offer.getOfferId());
                    JSArray phases = new JSArray();
                    for (ProductDetails.PricingPhase phase : offer.getPricingPhases().getPricingPhaseList()) {
                        JSObject p = new JSObject();
                        p.put("formattedPrice", phase.getFormattedPrice());
                        p.put("priceAmountMicros", phase.getPriceAmountMicros());
                        p.put("currencyCode", phase.getPriceCurrencyCode());
                        p.put("billingPeriod", phase.getBillingPeriod());
                        p.put("recurrenceMode", phase.getRecurrenceMode());
                        phases.put(p);
                    }
                    plan.put("pricingPhases", phases);
                    plans.put(plan);
                }
            }
            JSObject result = new JSObject();
            result.put("productId", details.getProductId());
            result.put("title", details.getName());
            result.put("plans", plans);
            call.resolve(result);
        }));
    }

    @PluginMethod
    public void purchase(PluginCall call) {
        String productId = call.getString("productId");
        String basePlanId = call.getString("basePlanId");
        String accountHash = call.getString("accountHash");
        String period = call.getString("period");
        String priceMicros = call.getString("priceAmountMicros");
        String currency = call.getString("currencyCode");
        String formattedPrice = call.getString("formattedPrice");
        String expectedPeriod = "plus-monthly".equals(basePlanId) ? "P1M" : "plus-yearly".equals(basePlanId) ? "P1Y" : null;
        if (!"plushlife_plus".equals(productId) || expectedPeriod == null || !expectedPeriod.equals(period)
            || accountHash == null || !accountHash.matches("[0-9a-f]{64}")
            || priceMicros == null || !priceMicros.matches("[1-9][0-9]{0,15}")
            || currency == null || !currency.matches("[A-Z]{3}") || formattedPrice == null || formattedPrice.trim().isEmpty()) {
            call.reject("Check the latest Google Play price before buying.");
            return;
        }
        if (pendingPurchaseCall != null) {
            call.reject("A purchase is already open.");
            return;
        }
        whenConnected(call, () -> queryProduct(call, productId, details -> {
            String offerToken = null;
            List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
            if (offers != null) {
                for (ProductDetails.SubscriptionOfferDetails offer : offers) {
                    if (!basePlanId.equals(offer.getBasePlanId()) || offer.getOfferId() != null) continue;
                    List<ProductDetails.PricingPhase> phases = offer.getPricingPhases().getPricingPhaseList();
                    if (phases.size() != 1) continue;
                    ProductDetails.PricingPhase phase = phases.get(0);
                    if (phase.getRecurrenceMode() == ProductDetails.RecurrenceMode.INFINITE_RECURRING
                        && period.equals(phase.getBillingPeriod())
                        && priceMicros.equals(Long.toString(phase.getPriceAmountMicros()))
                        && currency.equals(phase.getPriceCurrencyCode())
                        && formattedPrice.equals(phase.getFormattedPrice())) {
                        offerToken = offer.getOfferToken();
                        break;
                    }
                }
            }
            if (offerToken == null) {
                call.reject("The price or plan changed. Check Google Play prices again.");
                return;
            }
            BillingFlowParams.ProductDetailsParams productParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                .setProductDetails(details)
                .setOfferToken(offerToken)
                .build();
            BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(productParams))
                .setObfuscatedAccountId(accountHash)
                .build();
            getActivity().runOnUiThread(() -> {
                if (pendingPurchaseCall != null) { call.reject("A purchase is already open."); return; }
                pendingPurchaseCall = call;
                call.setKeepAlive(true);
                BillingResult launch = client().launchBillingFlow(getActivity(), flowParams);
                if (launch.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    pendingPurchaseCall = null;
                    call.setKeepAlive(false);
                    call.reject("Google Play couldn't open the purchase.", String.valueOf(launch.getResponseCode()));
                }
            });
        }));
    }

    @Override
    public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        PluginCall call = pendingPurchaseCall;
        pendingPurchaseCall = null;
        if (call == null) return;
        call.setKeepAlive(false);
        int code = result.getResponseCode();
        JSObject out = new JSObject();
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            out.put("status", "cancelled");
            call.resolve(out);
            return;
        }
        if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            out.put("status", "already_owned");
            call.resolve(out);
            return;
        }
        if (code != BillingClient.BillingResponseCode.OK || purchases == null || purchases.isEmpty()) {
            call.reject("The purchase didn't finish.", String.valueOf(code));
            return;
        }
        Purchase purchase = purchases.get(0);
        out.put("status", purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED ? "purchased" : "pending");
        out.put("purchaseToken", purchase.getPurchaseToken());
        call.resolve(out);
    }

    @PluginMethod
    public void queryPurchases(PluginCall call) {
        whenConnected(call, () -> client().queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
            (billingResult, purchases) -> {
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject("Couldn't read purchases from Google Play.");
                    return;
                }
                JSArray list = new JSArray();
                if (purchases != null) {
                    for (Purchase purchase : purchases) {
                        if (purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                        JSObject item = new JSObject();
                        item.put("purchaseToken", purchase.getPurchaseToken());
                        item.put("products", new JSArray(purchase.getProducts()));
                        list.put(item);
                    }
                }
                JSObject result = new JSObject();
                result.put("purchases", list);
                call.resolve(result);
            }));
    }

    @PluginMethod
    public void manageSubscription(PluginCall call) {
        String productId = call.getString("productId");
        String url = "https://play.google.com/store/account/subscriptions?package=" + getContext().getPackageName();
        if (isSafeId(productId)) url += "&sku=" + Uri.encode(productId);
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Couldn't open Google Play subscriptions.");
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (billingClient != null) {
            billingClient.endConnection();
            billingClient = null;
        }
        super.handleOnDestroy();
    }
}
