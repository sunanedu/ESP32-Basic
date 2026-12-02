import { StyleSheet } from 'react-native';
export const colors = {
  background: '#FFFFFF', text: '#17212F', secondary: '#64748B', border: '#DCE3EC',
  surface: '#F7F9FC', blue: '#2563EB', blueLight: '#EFF6FF', green: '#15803D',
  greenLight: '#ECFDF1', amber: '#B45309', amberLight: '#FFFBEB', red: '#B91C1C',
};
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingBottom: 28, gap: 16 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: colors.border,
    padding: 16, elevation: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: colors.text, fontSize: 27, fontWeight: '700', letterSpacing: -0.5 },
  heading: { color: colors.text, fontSize: 17, fontWeight: '600' },
  body: { color: colors.text, fontSize: 15, lineHeight: 23 },
  secondary: { color: colors.secondary, fontSize: 13, lineHeight: 20 },
  caption: { color: colors.secondary, fontSize: 12, lineHeight: 18 },
  label: { color: colors.text, fontSize: 14, fontWeight: '600', marginBottom: 7 },
  input: { minHeight: 50, borderWidth: 1, borderColor: colors.border, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 11, fontSize: 16, color: colors.text, backgroundColor: '#FFFFFF' },
  readonly: { backgroundColor: colors.surface, color: colors.secondary },
  error: { color: colors.red, fontSize: 13, lineHeight: 20 },
});
