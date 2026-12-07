// 서버 오류 코드 → 학생에게 보여줄 문구
const MESSAGES: Record<string, string> = {
    register_closed: '오늘 할일 등록 시간이 지났어요. 마감 전에 하나라도 등록해 둬야 나중에 추가할 수 있어요',
    day_passed: '완료 마감 시간이 지났어요',
    not_today: '오늘 날짜에만 등록할 수 있어요',
    cannot_edit: '지금 상태에서는 수정할 수 없어요',
    photo_busy: '사진을 읽는 중이에요. 잠시 뒤에 다시 해주세요',
    photo_bad_image: '사진 파일을 읽을 수 없어요. 다른 사진으로 해주세요',
    photo_parse_failed: '사진에서 할일을 읽지 못했어요. 다시 시도하거나 직접 입력해주세요',
};

export function errorMessage(e: unknown, fallback: string): string {
    const code = e instanceof Error ? e.message : '';
    return MESSAGES[code] ?? (code || fallback);
}
