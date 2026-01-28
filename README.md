# Obsidian Todo Mover

TODO 파일에서 완료된 항목(`- [x]`)을 DONE 파일로 자동으로 이동하는 Obsidian 플러그인.

## 동작 방식

1. `__TODO.md`에서 완료 체크된 항목(`- [x]`)을 찾음
2. 하위 항목(인덴트된 줄)도 함께 수집
3. 카테고리(`###` 헤더) 아래에 있으면 `[카테고리명]` 접두사 추가
4. `__DONE.md`에 날짜 헤더와 함께 이동

### 예시

**이동 전 `__TODO.md`:**
```markdown
### Work
- [x] 보고서 작성
  - 초안 완료
- [ ] 회의 준비
```

**이동 후 `__DONE.md`:**
```markdown
## Completed on 2026-01-28
- [x] [Work] 보고서 작성
  - 초안 완료
```

## 설치

이 저장소를 Obsidian vault의 `.obsidian/plugins/obsidian-todo-mover/`에 클론합니다.

```bash
cd /path/to/vault/.obsidian/plugins/
git clone https://github.com/junhocho/obsidian-todo-mover.git
cd obsidian-todo-mover
npm install && npm run build
```

Obsidian → Settings → Community Plugins → Todo Mover → Enable

## 사용법

### 커맨드

| 커맨드 | 설명 |
| --- | --- |
| `Todo Mover: Move completed tasks to DONE` | 완료 항목 이동 실행 |

리본 아이콘(체크 표시)을 클릭해도 동일하게 동작합니다.

### Settings

| 설정 | 설명 | 기본값 |
| --- | --- | --- |
| TODO file path | 소스 파일 경로 | `__TODO.md` |
| DONE file path | 목적 파일 경로 | `__DONE.md` |
| Date format | 날짜 헤더 포맷 (moment.js) | `YYYY-MM-DD` |
| Category header level | 카테고리로 인식할 헤딩 레벨 | `3` (###) |
| Show ribbon icon | 좌측 사이드바 아이콘 표시 | `true` |
| Show notifications | 성공/에러 알림 표시 | `true` |

## 빌드

```bash
npm install
npm run build      # production 빌드
npm run dev        # watch 모드
```

## License

MIT
