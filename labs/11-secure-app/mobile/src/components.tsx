import React, { type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View, type TextInputProps } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, styles } from './theme';
import type { IconKey } from './domain/models';

export type IconName = React.ComponentProps<typeof Ionicons>['name'] | 'plug';
export function Icon({ name, size = 22, color = colors.secondary }: { name: IconName; size?: number; color?: string }) {
  return name === 'plug' ? <MaterialCommunityIcons name="power-plug-outline" size={size} color={color} />
    : <Ionicons name={name} size={size} color={color} />;
}
export const profileIcon: Record<IconKey, IconName> = { home: 'home-outline',
  thermometer: 'thermometer-outline', water: 'water-outline', plug: 'plug' };

export function IconButton({ icon, label, onPress, disabled = false, blue = false, testID }: {
  icon: IconName; label: string; onPress: () => void; disabled?: boolean; blue?: boolean; testID?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    testID={testID} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [local.iconButton, blue && { backgroundColor: colors.blueLight, borderColor: '#D6E4FF' },
      pressed && { backgroundColor: blue ? '#DFEAFF' : colors.surface }, disabled && { opacity: 0.4 }]}>
    <Icon name={icon} color={blue ? colors.blue : colors.text} />
  </Pressable>;
}
export function Button({ children, onPress, secondary = false, disabled = false, busy = false,
  danger = false, testID }: { children: string; onPress: () => void; secondary?: boolean;
  disabled?: boolean; busy?: boolean; danger?: boolean; testID?: string }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy }}
    disabled={disabled || busy} onPress={onPress} testID={testID}
    style={({ pressed }) => [local.button, secondary && local.secondaryButton,
      danger && { backgroundColor: '#FFF1F2', borderColor: '#FECDD3' },
      pressed && { backgroundColor: danger ? '#FFE4E6' : secondary ? colors.surface : colors.bluePressed },
      (disabled || busy) && { opacity: 0.45 }]}>
    {busy ? <ActivityIndicator color={secondary ? colors.blue : '#FFFFFF'} />
      : <Text style={[local.buttonText, secondary && { color: colors.secondary }, danger && { color: colors.red }]}>{children}</Text>}
  </Pressable>;
}
export function Card({ children, testID }: { children: ReactNode; testID?: string }) {
  return <View style={styles.card} testID={testID}>{children}</View>;
}
export function Field({ label, helper, ...props }: TextInputProps & { label: string; helper?: string }) {
  return <View style={{ gap: 2 }}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor="#94A3B8" {...props}
      style={[styles.input, props.editable === false && styles.readonly, props.style]} />
    {helper ? <Text style={styles.caption}>{helper}</Text> : null}
  </View>;
}
export function Screen({ title, subtitle, onBack, actions, children }: {
  title: string; subtitle?: string; onBack?: () => void; actions?: ReactNode;
  children: ReactNode;
}) {
  return <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={local.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag" bounces={false} overScrollMode="never"
        showsVerticalScrollIndicator={false}>
        <View style={local.header}>
          {onBack ? <IconButton icon="arrow-back" label="ย้อนกลับ" onPress={onBack} testID="back" /> : null}
          <View style={{ flex: 1 }}>
            <Text style={styles.title} accessibilityRole="header">{title}</Text>
            {subtitle ? <Text style={styles.secondary}>{subtitle}</Text> : null}
          </View>
          {actions}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
export function Sheet({ visible, title, onClose, children }: {
  visible: boolean; title: string; onClose: () => void; children: ReactNode;
}) {
  return <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
    <View style={local.scrim}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="ปิดหน้าต่าง" />
      <SafeAreaView style={local.sheet} edges={['bottom']}>
        <View style={[styles.row, { paddingHorizontal: 20, paddingVertical: 8 }]}>
          <Text style={[styles.heading, { flex: 1 }]}>{title}</Text>
          <IconButton icon="close" label="ปิด" onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0, gap: 14 }}>{children}</ScrollView>
      </SafeAreaView>
    </View>
  </Modal>;
}
export function Pill({ text, tone = 'neutral' }: { text: string; tone?: 'green' | 'amber' | 'neutral' }) {
  const fg = tone === 'green' ? colors.green : tone === 'amber' ? colors.amber : colors.secondary;
  const bg = tone === 'green' ? colors.greenLight : tone === 'amber' ? colors.amberLight : colors.surface;
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: bg,
    paddingHorizontal: 10, paddingVertical: 8, borderRadius: 20, flexShrink: 1 }}>
    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fg }} />
    <Text style={{ color: fg, fontSize: 11, fontWeight: '600', flexShrink: 1 }}>{text}</Text>
  </View>;
}
export const local = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 },
  scroll: { flex: 1 },
  iconButton: { minWidth: 48, minHeight: 48, borderRadius: 14, borderWidth: 1,
    borderColor: colors.border, elevation: 0, alignItems: 'center', justifyContent: 'center' },
  button: { backgroundColor: colors.blue, borderWidth: 1, borderColor: colors.blue, minHeight: 50,
    borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, elevation: 0, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  secondaryButton: { backgroundColor: '#FFFFFF', borderColor: colors.border },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.18)' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85%' },
});
