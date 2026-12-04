#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(RNInAppWidgetModule, NSObject)
RCT_EXTERN_METHOD(saveInApps:(NSString *)json)
RCT_EXTERN_METHOD(clearInApps)
@end
