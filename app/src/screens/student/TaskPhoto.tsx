import React, { useRef, useState } from 'react';
import {
    View, Text, TextInput, Image, StyleSheet, TouchableOpacity,
    ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type { StudentStackParams } from '../../navigation/RootNavigator';
import { useAppStore } from '../../store/appStore';
import { formatDay } from '../../lib/days';
import { errorMessage } from '../../lib/errors';
import { colors, fontFamilies, fontSizes, radius, shadows } from '../../theme';

type Props = {
    navigation: NativeStackNavigationProp<StudentStackParams, 'TaskPhoto'>;
    route: RouteProp<StudentStackParams, 'TaskPhoto'>;
};

// 글씨를 읽을 만큼은 크고, 올리기엔 가벼운 크기 (가로 1600px JPEG ≈ 0.3~0.6MB)
const PHOTO_WIDTH = 1600;
const MAX_TASKS = 20;

type Row = { key: number; title: string; memo: string };
let nextKey = 1;
const newRow = (title = '', memo = ''): Row => ({ key: nextKey++, title, memo });

// 사진으로 할일 등록 — 플래너/숙제 안내문 사진을 서버가 읽어 할일 목록을 채워준다 (기본은 과목별로 묶음).
// 학생이 직접 고치거나 "하나씩 나눠줘" 처럼 다시 정리를 요청한 뒤 한 번에 계획 상신
export function TaskPhotoScreen({ navigation, route }: Props) {
    const { day } = route.params;
    const [photoUri, setPhotoUri] = useState<string | null>(null);
    const [rows, setRows] = useState<Row[] | null>(null);  // null = 아직 사진을 읽지 않음
    const [parsing, setParsing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState('');
    const imageRef = useRef<string | null>(null);  // 다시 정리할 때 같은 사진을 또 보낸다
    const parseTaskPhoto = useAppStore(s => s.parseTaskPhoto);
    const createTasks = useAppStore(s => s.createTasks);
    // 오늘 이미 등록한 할일 — 서버가 사진 결과에서 이것과 겹치는 항목을 빼준다
    const existingCount = useAppStore(s => s.tasks.filter(t => t.day === day && t.status !== 'delete_requested').length);

    const pickFrom = async (source: 'camera' | 'library') => {
        const permission = source === 'camera'
            ? await ImagePicker.requestCameraPermissionsAsync()
            : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
            Alert.alert('권한 필요', source === 'camera' ? '카메라 권한이 필요해요' : '갤러리 권한이 필요해요');
            return;
        }
        const result = source === 'camera'
            ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
            : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
        if (result.canceled) return;

        const asset = result.assets[0];
        setPhotoUri(asset.uri);
        setRows(null);
        setFeedback('');
        imageRef.current = null;
        setParsing(true);
        try {
            const context = ImageManipulator.manipulate(asset.uri);
            if (asset.width > PHOTO_WIDTH) context.resize({ width: PHOTO_WIDTH });
            const rendered = await context.renderAsync();
            const saved = await rendered.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
            if (!saved.base64) throw new Error('photo_bad_image');

            imageRef.current = `data:image/jpeg;base64,${saved.base64}`;
            const tasks = await parseTaskPhoto(imageRef.current);
            setRows(tasks.map(t => newRow(t.title, t.memo)));
            if (tasks.length === 0) {
                if (existingCount > 0) Alert.alert('새 할일이 없어요', '사진 속 할일은 이미 모두 등록돼 있어요');
                else Alert.alert('할일을 못 찾았어요', '할일이 잘 보이게 다시 찍거나, 직접 추가해주세요');
            }
        } catch (e: unknown) {
            Alert.alert('오류', errorMessage(e, '사진을 읽지 못했어요'));
        } finally {
            setParsing(false);
        }
    };

    // 지금 목록(손으로 고친 것 포함)을 요청 문장대로 다시 정리
    const handleRevise = async () => {
        const text = feedback.trim();
        if (!text || !imageRef.current || !rows) return;
        setParsing(true);
        try {
            const tasks = await parseTaskPhoto(imageRef.current, {
                current: rows.map(r => ({ title: r.title.trim(), memo: r.memo.trim() })),
                feedback: text,
            });
            setRows(tasks.map(t => newRow(t.title, t.memo)));
            setFeedback('');
        } catch (e: unknown) {
            Alert.alert('오류', errorMessage(e, '다시 정리하지 못했어요'));
        } finally {
            setParsing(false);
        }
    };

    const update = (key: number, patch: Partial<Row>) =>
        setRows(rs => rs && rs.map(r => r.key === key ? { ...r, ...patch } : r));
    const remove = (key: number) => setRows(rs => rs && rs.filter(r => r.key !== key));
    const add = () => setRows(rs => [...(rs ?? []), newRow()]);

    const handleSave = async () => {
        if (!rows || rows.length === 0) { Alert.alert('등록할 할일이 없어요'); return; }
        if (rows.some(r => !r.title.trim())) { Alert.alert('제목이 빈 할일이 있어요', '제목을 채우거나 지워주세요'); return; }
        setSaving(true);
        try {
            await createTasks(day, rows.map(r => ({ title: r.title.trim(), memo: r.memo.trim() || undefined })));
            navigation.goBack();
        } catch (e: unknown) {
            Alert.alert('오류', errorMessage(e, '등록 실패'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Text style={styles.backText}>✕</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>📷 사진으로 할일 등록</Text>
                    <View style={{ width: 36 }} />
                </View>

                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <Text style={styles.dayText}>{formatDay(day)}</Text>

                    {photoUri && (
                        <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="contain" />
                    )}

                    {!parsing && (
                        <View style={styles.pickRow}>
                            <TouchableOpacity style={styles.pickBtn} onPress={() => pickFrom('camera')}>
                                <Text style={styles.pickBtnText}>📷 {photoUri ? '다시 찍기' : '카메라'}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.pickBtn} onPress={() => pickFrom('library')}>
                                <Text style={styles.pickBtnText}>🖼 {photoUri ? '다른 사진' : '갤러리'}</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {!photoUri && (
                        <Text style={styles.hint}>
                            플래너나 숙제 안내문을 찍으면{'\n'}할일 목록을 자동으로 채워줘요
                            {existingCount > 0 ? `\n\n오늘 이미 등록한 할일 ${existingCount}개와\n겹치는 건 빼고 보여줘요` : ''}
                        </Text>
                    )}

                    {parsing && (
                        <View style={styles.parsing}>
                            <ActivityIndicator size="large" color={colors.ocean[500]} />
                            <Text style={styles.parsingText}>
                                {rows ? '요청대로 다시 정리하는 중…' : '사진에서 할일을 읽는 중…'} (10초쯤 걸려요)
                            </Text>
                        </View>
                    )}

                    {!parsing && rows && (
                        <>
                            <Text style={styles.label}>
                                읽어낸 할일 {rows.length}개 — 틀린 곳은 고치고, 필요 없는 건 지워요
                            </Text>
                            {rows.map((r, i) => (
                                <View key={r.key} style={styles.rowCard}>
                                    <View style={styles.rowHead}>
                                        <Text style={styles.rowNum}>{i + 1}</Text>
                                        <TextInput
                                            style={[styles.input, styles.titleInput]}
                                            placeholder="제목 (예: 수학)"
                                            placeholderTextColor={colors.ink[300]}
                                            value={r.title}
                                            onChangeText={title => update(r.key, { title })}
                                            maxLength={100}
                                        />
                                        <TouchableOpacity onPress={() => remove(r.key)} style={styles.removeBtn}>
                                            <Text style={styles.removeText}>✕</Text>
                                        </TouchableOpacity>
                                    </View>
                                    <TextInput
                                        style={[styles.input, styles.memoInput]}
                                        placeholder="메모 (선택)"
                                        placeholderTextColor={colors.ink[300]}
                                        value={r.memo}
                                        onChangeText={memo => update(r.key, { memo })}
                                        maxLength={500}
                                        multiline
                                    />
                                </View>
                            ))}
                            {rows.length < MAX_TASKS && (
                                <TouchableOpacity style={styles.addRowBtn} onPress={add}>
                                    <Text style={styles.addRowText}>+ 할일 직접 추가</Text>
                                </TouchableOpacity>
                            )}

                            {imageRef.current && (
                                <View style={styles.reviseBox}>
                                    <Text style={styles.reviseLabel}>🪄 이렇게 다시 정리해줘</Text>
                                    <View style={styles.reviseRow}>
                                        <TextInput
                                            style={[styles.input, styles.reviseInput]}
                                            placeholder="예: 하나씩 나눠줘 / 수학만 나눠줘"
                                            placeholderTextColor={colors.ink[300]}
                                            value={feedback}
                                            onChangeText={setFeedback}
                                            maxLength={300}
                                            returnKeyType="send"
                                            onSubmitEditing={handleRevise}
                                        />
                                        <TouchableOpacity
                                            style={[styles.reviseBtn, !feedback.trim() && { opacity: 0.4 }]}
                                            onPress={handleRevise}
                                            disabled={!feedback.trim()}
                                        >
                                            <Text style={styles.reviseBtnText}>요청</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            )}
                        </>
                    )}
                </ScrollView>

                {rows && rows.length > 0 && !parsing && (
                    <View style={styles.footer}>
                        <TouchableOpacity
                            style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                            onPress={handleSave}
                            disabled={saving}
                        >
                            {saving
                                ? <ActivityIndicator color="#fff" />
                                : <Text style={styles.saveBtnText}>📋 {rows.length}개 계획 상신하기</Text>
                            }
                        </TouchableOpacity>
                    </View>
                )}
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    flex: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.ink[100],
    },
    backBtn: { padding: 4, width: 36 },
    backText: { fontSize: 18, color: colors.ink[500] },
    title: {
        flex: 1,
        fontFamily: fontFamilies.display,
        fontSize: fontSizes['2xl'],
        color: colors.ink[900],
        textAlign: 'center',
    },
    content: { padding: 20, paddingBottom: 40 },
    dayText: {
        fontFamily: fontFamilies.bodyBold,
        fontSize: fontSizes.base,
        color: colors.ink[700],
        marginBottom: 12,
    },
    photo: {
        width: '100%',
        height: 220,
        borderRadius: radius.md,
        backgroundColor: colors.paper2,
        marginBottom: 12,
    },
    pickRow: { flexDirection: 'row', gap: 10 },
    pickBtn: {
        flex: 1,
        borderRadius: radius.pill,
        paddingVertical: 12,
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: colors.ocean[500],
    },
    pickBtnText: {
        fontFamily: fontFamilies.bodyBold,
        fontSize: fontSizes.base,
        color: colors.ocean[700],
    },
    hint: {
        fontFamily: fontFamilies.body,
        fontSize: fontSizes.base,
        color: colors.ink[300],
        textAlign: 'center',
        lineHeight: 24,
        marginTop: 40,
    },
    parsing: { alignItems: 'center', paddingVertical: 32, gap: 12 },
    parsingText: {
        fontFamily: fontFamilies.bodyMed,
        fontSize: fontSizes.sm,
        color: colors.ink[500],
    },
    label: {
        fontFamily: fontFamilies.bodyBold,
        fontSize: fontSizes.sm,
        color: colors.ink[500],
        marginTop: 20,
        marginBottom: 10,
    },
    rowCard: {
        backgroundColor: colors.card,
        borderRadius: radius.md,
        padding: 12,
        marginBottom: 10,
        gap: 8,
        ...shadows.card,
    },
    rowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    rowNum: {
        fontFamily: fontFamilies.bodyBold,
        fontSize: fontSizes.sm,
        color: colors.ink[300],
        width: 18,
        textAlign: 'center',
    },
    input: {
        borderWidth: 1.5,
        borderColor: colors.ink[200],
        borderRadius: radius.md,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontFamily: fontFamilies.body,
        fontSize: fontSizes.base,
        color: colors.ink[900],
    },
    titleInput: { flex: 1, fontFamily: fontFamilies.bodyMed },
    memoInput: { marginLeft: 26, fontSize: fontSizes.sm, textAlignVertical: 'top' },
    removeBtn: { padding: 6 },
    removeText: { fontSize: 16, color: colors.coral[500] },
    addRowBtn: {
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: colors.ink[200],
        paddingVertical: 12,
        alignItems: 'center',
    },
    addRowText: {
        fontFamily: fontFamilies.bodyBold,
        fontSize: fontSizes.sm,
        color: colors.ink[500],
    },
    reviseBox: {
        marginTop: 20,
        padding: 12,
        borderRadius: radius.md,
        backgroundColor: colors.paper2,
        gap: 8,
    },
    reviseLabel: {
        fontFamily: fontFamilies.bodyBold,
        fontSize: fontSizes.sm,
        color: colors.ink[700],
    },
    reviseRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    reviseInput: { flex: 1, backgroundColor: colors.card, fontSize: fontSizes.sm },
    reviseBtn: {
        backgroundColor: colors.sky[500],
        borderRadius: radius.pill,
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    reviseBtnText: {
        fontFamily: fontFamilies.bodyBold,
        fontSize: fontSizes.sm,
        color: '#fff',
    },
    footer: {
        padding: 16,
        borderTopWidth: 1,
        borderTopColor: colors.ink[100],
    },
    saveBtn: {
        backgroundColor: colors.ocean[500],
        borderRadius: radius.pill,
        paddingVertical: 14,
        alignItems: 'center',
    },
    saveBtnText: {
        fontFamily: fontFamilies.bodyBold,
        fontSize: fontSizes.lg,
        color: '#fff',
    },
});
