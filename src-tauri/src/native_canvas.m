#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>
#include <stdbool.h>
#include <stdint.h>
#include <math.h>

@interface CatzCanvasView : NSView
@property(nonatomic, strong) CALayer *frameLayer;
@property(nonatomic, strong) CALayer *menuShadow;
@end

@implementation CatzCanvasView
- (NSView *)hitTest:(NSPoint)point {
    // WebKit continues to receive the existing pet clicks and drags.
    return nil;
}
@end

static char canvasKey;

static CALayer *transparentWebViewLayer(WKWebView *webView) {
    NSWindow *window = webView.window;
    if (!window) {
        return nil;
    }
    window.opaque = NO;
    window.backgroundColor = NSColor.clearColor;
    webView.wantsLayer = YES;
    return webView.layer;
}

static CAShapeLayer *overlayMaskForWebView(WKWebView *webView) {
    CALayer *layer = webView.layer;
    CAShapeLayer *mask = (CAShapeLayer *)layer.mask;
    if (!mask) {
        layer = transparentWebViewLayer(webView);
        if (!layer) {
            return nil;
        }
        mask = [CAShapeLayer layer];
        mask.fillColor = NSColor.whiteColor.CGColor;
        layer.mask = mask;
    }
    return mask;
}

static CatzCanvasView *canvasForWebView(WKWebView *webView) {
    CatzCanvasView *canvas = objc_getAssociatedObject(webView, &canvasKey);
    if (canvas) {
        return canvas;
    }
    NSView *parent = webView.superview;
    // A mask with no painted pixels hides WebKit's background while keeping
    // the WebView attached for animation, input and its Canvas renderer.
    if (!parent || !overlayMaskForWebView(webView)) {
        return nil;
    }

    canvas = [[CatzCanvasView alloc] initWithFrame:webView.frame];
    canvas.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    canvas.wantsLayer = YES;
    canvas.frameLayer = [CALayer layer];
    canvas.frameLayer.frame = canvas.bounds;
    canvas.frameLayer.autoresizingMask = kCALayerWidthSizable | kCALayerHeightSizable;
    canvas.frameLayer.contentsGravity = kCAGravityResize;
    [canvas.layer addSublayer:canvas.frameLayer];
    canvas.menuShadow = [CALayer layer];
    canvas.menuShadow.shadowColor = NSColor.blackColor.CGColor;
    canvas.menuShadow.shadowOpacity = 0.25;
    canvas.menuShadow.shadowRadius = 12;
    canvas.menuShadow.shadowOffset = CGSizeMake(0, -6);
    [canvas.layer addSublayer:canvas.menuShadow];
    [parent addSubview:canvas positioned:NSWindowBelow relativeTo:webView];
    objc_setAssociatedObject(webView, &canvasKey, canvas, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    return canvas;
}

bool catz_prepare_native_canvas(void *webview) {
    @autoreleasepool {
        return canvasForWebView((__bridge WKWebView *)webview) != nil;
    }
}

void catz_prepare_native_popup(void *webview) {
    @autoreleasepool {
        overlayMaskForWebView((__bridge WKWebView *)webview);
    }
}

void catz_round_native_window(void *webview, double radius) {
    @autoreleasepool {
        WKWebView *webView = (__bridge WKWebView *)webview;
        CALayer *layer = transparentWebViewLayer(webView);
        layer.cornerRadius = radius;
        layer.masksToBounds = YES;
        [webView.window invalidateShadow];
    }
}

bool catz_render_native_canvas(void *webview, const uint8_t *bytes, uint32_t width, uint32_t height) {
    @autoreleasepool {
        CatzCanvasView *canvas = canvasForWebView((__bridge WKWebView *)webview);
        if (!canvas) {
            return false;
        }

        const size_t rowBytes = (size_t)width * 4;
        NSData *pixels = [NSData dataWithBytes:bytes length:rowBytes * height];
        CGDataProviderRef provider = CGDataProviderCreateWithCFData((__bridge CFDataRef)pixels);
        if (!provider) {
            return false;
        }
        CGColorSpaceRef colorSpace = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
        if (!colorSpace) {
            CGDataProviderRelease(provider);
            return false;
        }
        CGImageRef frame = CGImageCreate(width, height, 8, 32, rowBytes, colorSpace,
            kCGBitmapByteOrder32Big | kCGImageAlphaLast, provider, NULL, true,
            kCGRenderingIntentDefault);
        CGColorSpaceRelease(colorSpace);
        CGDataProviderRelease(provider);
        if (!frame) {
            return false;
        }
        [CATransaction begin];
        [CATransaction setDisableActions:YES];
        canvas.frameLayer.contents = (__bridge id)frame;
        [CATransaction commit];
        CGImageRelease(frame);
        return true;
    }
}

typedef struct {
    double x, y, width, height, radius;
    bool menuShadow;
    bool diamond;
} CatzOverlayRegion;

void catz_set_native_overlay_regions(void *webview, const CatzOverlayRegion *regions, size_t count) {
    @autoreleasepool {
        WKWebView *webView = (__bridge WKWebView *)webview;
        CAShapeLayer *mask = overlayMaskForWebView(webView);
        if (!mask) {
            return;
        }
        const NSRect bounds = webView.bounds;
        CatzCanvasView *canvas = objc_getAssociatedObject(webView, &canvasKey);
        CGPathRef menuShadowPath = NULL;
        CGMutablePathRef path = CGPathCreateMutable();
        for (size_t index = 0; index < count; index++) {
            const CatzOverlayRegion region = regions[index];
            const CGFloat y = webView.isFlipped ? region.y : NSHeight(bounds) - region.y - region.height;
            const CGRect rect = CGRectMake(region.x, y, region.width, region.height);
            if (CGRectIntersectsRect(bounds, rect)) {
                const CGFloat radius = MAX(0, MIN(region.radius, MIN(rect.size.width, rect.size.height) / 2));
                if (region.diamond) {
                    // CSS reports the bounding box of the rotated speech pointer.
                    const CGFloat side = MIN(rect.size.width, rect.size.height) * M_SQRT1_2;
                    CGAffineTransform transform = CGAffineTransformMakeTranslation(CGRectGetMidX(rect), CGRectGetMidY(rect));
                    transform = CGAffineTransformRotate(transform, M_PI_4);
                    CGPathAddRect(path, &transform, CGRectMake(-side / 2, -side / 2, side, side));
                } else {
                    CGPathAddRoundedRect(path, NULL, rect, radius, radius);
                }
                if (region.menuShadow && canvas && !menuShadowPath) {
                    const NSRect canvasRect = [canvas convertRect:rect fromView:webView];
                    menuShadowPath = CGPathCreateWithRoundedRect(canvasRect, radius, radius, NULL);
                }
            }
        }
        [CATransaction begin];
        [CATransaction setDisableActions:YES];
        mask.frame = webView.layer.bounds;
        mask.path = path;
        canvas.menuShadow.frame = canvas.layer.bounds;
        canvas.menuShadow.shadowPath = menuShadowPath;
        canvas.menuShadow.hidden = menuShadowPath == NULL;
        [CATransaction commit];
        CGPathRelease(path);
        if (menuShadowPath) {
            CGPathRelease(menuShadowPath);
        }
        if (webView.window.hasShadow) {
            [webView.window invalidateShadow];
        }
    }
}
