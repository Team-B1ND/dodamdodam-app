import React, { useCallback, useState, type PropsWithChildren } from "react";
import { StyleSheet, View, type ColorValue, type LayoutChangeEvent, type ViewProps } from "react-native";
import Svg, { Path } from "react-native-svg";
import { getSvgPath } from "react-native-figma-squircle";

interface SquircleParams {
  cornerRadius: number;
  cornerSmoothing: number;
  fillColor?: ColorValue;
}

interface SquircleViewProps extends ViewProps {
  squircleParams: SquircleParams;
}

interface Size {
  width: number;
  height: number;
}

// react-native-figma-squircle의 SquircleView는 마운트 때 measureInWindow로 크기를 한 번만 잰다.
// 화면이 가려진 채 마운트되면(딥링크 콜드 스타트 등) 0×0으로 고정되고, iOS에서 viewBox "0 0 0 0"을
// 그리면서 NaN 좌표로 앱이 종료된다. onLayout으로 크기를 계속 따라가고 0일 때는 그리지 않는다.
export const SquircleView = ({
  squircleParams: { cornerRadius, cornerSmoothing, fillColor = "#000" },
  children,
  onLayout,
  ...rest
}: PropsWithChildren<SquircleViewProps>) => {
  const [size, setSize] = useState<Size | null>(null);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize(prev => (prev?.width === width && prev.height === height ? prev : { width, height }));
    onLayout?.(event);
  }, [onLayout]);

  const drawable = size !== null && size.width > 0 && size.height > 0;

  return (
    <View {...rest} onLayout={handleLayout}>
      {drawable && (
        <Svg
          style={StyleSheet.absoluteFill}
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          pointerEvents="none"
        >
          <Path
            d={getSvgPath({ width: size.width, height: size.height, cornerRadius, cornerSmoothing })}
            fill={fillColor}
          />
        </Svg>
      )}
      {children}
    </View>
  );
};
