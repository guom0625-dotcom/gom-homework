import React, { useState } from 'react';
import {
    View, Text, TextInput, StyleSheet, TouchableOpacity,
    ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type { StudentStackParams } from '../../navigation/RootNavigator';
import { useAppStore } from '../../store/appStore';
import { formatDay } from '../../lib/days';
import { errorMessage } from '../../lib/errors';
import { colors, fontFamilies, fontSizes, radius } from '../../theme';

type Props = {
    navigation: NativeStackNavigationProp<StudentStackParams, 'TaskRegister'>;
    route: RouteProp<StudentStackParams, 'TaskRegister'>;
};

export function TaskRegisterScreen({ navigation, route }: Props) {
    const { day, task } = route.params;
    const [title, setTitle] = useState(task?.title ?? '');
    const [memo, setMemo] = useState(task?.memo ?? '');
    const [loading, setLoading] = useState(false);
    const createTask = useAppStore(s => s.createTask);
    const editTask = useAppStore(s => s.editTask);

    // 이미 계획 승인을 받은 할일을 고치면 승인이 풀리고 다시 검토받아야 한다
    const losesApproval = task?.status === 'plan_approved' || task?.status === 'rejected';

    const handleSave = () => {
        if (!title.trim()) { Alert.alert('할일 제목을 입력해주세요'); return; }
        if (losesApproval) {
            Alert.alert('계획을 다시 검토받아요', '승인받은 계획을 고치면 매니저가 다시 승인해야 완료 상신할 수 있어요. 수정할까요?', [
                { text: '취소', style: 'cancel' },
                { text: '수정', onPress: () => { save(); } },
            ]);
            return;
        }
        save();
    };

    const save = async () => {
        setLoading(true);
        try {
            if (task) await editTask(task.id, title.trim(), memo.trim() || undefined);
            else await createTask(day, title.trim(), memo.trim() || undefined);
            navigation.goBack();
        } catch (e: unknown) {
            Alert.alert('오류', errorMessage(e, '저장 실패'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.flex}
            >
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Text style={styles.backText}>✕</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>{task ? '계획 수정' : `${formatDay(day)} 할일 추가`}</Text>
                    <View style={{ width: 36 }} />
                </View>

                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    {!task && (
                        <TouchableOpacity
                            style={styles.photoBtn}
                            onPress={() => navigation.replace('TaskPhoto', { day })}
                        >
                            <Text style={styles.photoBtnText}>📷 사진으로 한 번에 등록</Text>
                            <Text style={styles.photoBtnSub}>플래너·숙제 안내문을 찍으면 자동으로 채워줘요</Text>
                        </TouchableOpacity>
                    )}
                    <Text style={styles.label}>할일 제목 *</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="예: 수학 2단원 복습"
                        placeholderTextColor={colors.ink[300]}
                        value={title}
                        onChangeText={setTitle}
                        maxLength={100}
                        autoFocus={!!task}
                    />

                    <Text style={[styles.label, { marginTop: 20 }]}>메모 (선택)</Text>
                    <TextInput
                        style={[styles.input, styles.memoInput]}
                        placeholder="구체적으로 어떻게 할건지 써봐요"
                        placeholderTextColor={colors.ink[300]}
                        value={memo}
                        onChangeText={setMemo}
                        maxLength={500}
                        multiline
                        numberOfLines={4}
                        textAlignVertical="top"
                    />
                </ScrollView>

                <View style={styles.footer}>
                    <TouchableOpacity
                        style={[styles.saveBtn, loading && { opacity: 0.6 }]}
                        onPress={handleSave}
                        disabled={loading}
                    >
                        {loading
                            ? <ActivityIndicator color="#fff" />
                            : <Text style={styles.saveBtnText}>{task ? '📋 수정해서 다시 상신' : '📋 계획 상신하기'}</Text>
                        }
                    </TouchableOpacity>
                </View>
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
    content: { padding: 20 },
    photoBtn: {
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: colors.ocean[500],
        backgroundColor: colors.card,
        paddingVertical: 14,
        paddingHorizontal: 16,
        alignItems: 'center',
        marginBottom: 24,
        gap: 4,
    },
    photoBtnText: {
        fontFamily: fontFamilies.bodyBold,
        fontSize: fontSizes.base,
        color: colors.ocean[700],
    },
    photoBtnSub: {
        fontFamily: fontFamilies.body,
        fontSize: fontSizes.xs,
        color: colors.ink[500],
    },
    label: {
        fontFamily: fontFamilies.bodyBold,
        fontSize: fontSizes.sm,
        color: colors.ink[500],
        marginBottom: 8,
    },
    input: {
        borderWidth: 1.5,
        borderColor: colors.ink[200],
        borderRadius: radius.md,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontFamily: fontFamilies.body,
        fontSize: fontSizes.base,
        color: colors.ink[900],
    },
    memoInput: {
        minHeight: 100,
        paddingTop: 12,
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
