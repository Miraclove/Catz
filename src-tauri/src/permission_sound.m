#import <AppKit/AppKit.h>
#include <stdint.h>

void catz_play_permission_meow(const uint8_t *bytes, size_t length) {
    static NSSound *meow;
    @autoreleasepool {
        if (meow.isPlaying) return;
        if (!meow) {
            meow = [[NSSound alloc] initWithData:[NSData dataWithBytes:bytes length:length]];
            meow.volume = 0.35;
        }
        [meow play];
    }
}
