# 구글 플레이에 올릴 글

플레이 콘솔에 그대로 붙여 넣을 초안이다. 2026년 12월 27일에 구글 도움말을 읽고 썼다. 제출하기 전에 콘솔에 보이는 질문과 한 번 더 맞춰 본다.

서버를 켠 뒤의 앱을 기준으로 썼다. 서버 없이 먼저 올린다면 로그인, 링크, 계획 이야기를 모두 뺀다.

## 1. 스토어 소개 글

### 한국어

앱 이름 (30자까지)

> tripink: 사진으로 그리는 여행 노선도

짧은 설명 (80자까지)

> 여행 날짜를 선택하면 사진의 위치 정보로 다녀온 경로를 노선도처럼 그려 드려요

자세한 설명 (4,000자까지)

> tripink(트립잉크)는 사진에 저장된 촬영 시간과 위치로 여행 경로를 그리는 앱입니다. 여행 중에 따로 기록하지 않았어도 지난 여행의 지도를 만들 수 있어요.
>
> 여행 지도
> 출발일과 도착일을 선택하면 그 기간에 찍은 사진을 찾아 지도에 표시합니다. 날짜가 기억나지 않으면 최근 2년 사진에서 여행을 찾아 드려요.
>
> 날짜별 노선
> 하루가 노선 하나입니다. 1일차와 2일차가 다른 색으로 이어지고, 들른 장소는 역으로 표시돼요.
>
> 장소 편집
> 가까운 곳에서 찍은 사진을 한 장소로 묶고 이름을 붙입니다. 이름과 순서를 바꾸고 메모를 남길 수 있어요.
>
> 여행 계획
> 가고 싶은 장소를 날짜별로 추가하면 점선으로 이어집니다. 다녀온 뒤 사진을 불러오면 방문한 곳이 실선으로 바뀌어요.
>
> 링크 공유
> 링크를 받은 사람은 앱을 설치하지 않아도 여행을 볼 수 있습니다. 집처럼 공개하고 싶지 않은 장소는 숨길 수 있고, 링크는 언제든 끌 수 있어요.
>
> 개인정보
> 여행을 저장하기 전에는 사진과 위치를 서버로 보내지 않습니다. 현재 위치 권한을 요청하지 않으며, 계정은 앱에서 바로 삭제할 수 있어요.
>
> 안내
> 카메라의 위치 태그를 꺼 두었거나 메신저로 받은 사진은 위치 정보가 없어 지도에 표시되지 않습니다.
> 저장, 링크 공유, 여행 계획은 카카오 로그인이 필요합니다.

### 영어

앱 이름 (30자까지)

> tripink: Photo Trip Map

짧은 설명 (80자까지)

> Pick your trip dates and see your route as a metro map, drawn from your photos

자세한 설명 (4,000자까지)

> tripink draws the route of your trip from the time and location saved in your photos. You don't have to record anything while you travel, so it works for trips you've already taken.
>
> Trip map
> Choose your start and end dates, and tripink finds the photos you took and puts them on a map. If you don't remember the dates, it can look for trips in your photos from the last two years.
>
> A line for each day
> Each day is one line. Day 1 and day 2 are drawn in different colors, and the places you visited are the stations.
>
> Edit places
> Photos taken close together are grouped into one place with a name. You can rename places, change their order and add notes.
>
> Plan ahead
> Add the places you want to visit to each day, and they're joined with a dotted line. When you come back and add your photos, the places you visited turn solid.
>
> Share a link
> Anyone with the link can see your trip without installing the app. You can hide places such as your home, and turn the link off at any time.
>
> Privacy
> Photos and locations aren't sent to our server until you save a trip. tripink never asks for your current location, and you can delete your account in the app.
>
> Good to know
> Photos without location data, such as those taken with location tags off or received in a messenger, won't appear on the map.
> Saving, sharing and planning require a Kakao account. Place search currently covers Japan.

쓰지 않을 말: "최고", "1위", "신규", "무료 이벤트", "지금 다운로드". 구글이 소개 글에서 피하라고 한다.

## 2. 사진 권한 신고

구글은 사진 고르기 창(Photo Picker)으로 핵심 기능을 할 수 없는 앱만 사진첩 전체 권한(`READ_MEDIA_IMAGES`)을 쓰게 한다. 권한이 든 앱을 올리면 콘솔의 앱 콘텐츠 화면에 신고가 생긴다.

핵심 기능 설명

> tripink의 핵심 기능은 사용자가 고른 여행 기간에 찍은 사진을 모두 찾아, 사진에 기록된 시간과 위치로 여행 경로를 지도에 그리는 것입니다. 사용자는 가는 날과 오는 날만 고르고, 앱이 그 기간의 사진을 사진첩에서 찾습니다. 날짜를 잊은 사용자를 위해 지난 2년 사진의 시간과 위치로 여행 기간을 찾아 주는 기능도 있습니다.

사진 고르기 창으로 안 되는 이유

> 1. 여행 한 번에 사진이 보통 수십 장에서 수백 장입니다. 사진 고르기 창은 날짜 범위로 사진을 한꺼번에 가져올 수 없어, 사용자가 한 장씩 모두 골라야 합니다. 빠뜨린 사진이 있으면 경로가 틀리게 그려집니다.
> 2. 지난 여행을 찾는 기능은 여러 날의 사진을 비교해야 하므로, 사용자가 이미 고른 사진만으로는 할 수 없습니다.
> 3. 사진 고르기 창은 기본으로 사진의 위치 정보를 가립니다. 위치를 요청하는 기능은 최신 안드로이드에만 있어 대부분의 사용자에게 쓸 수 없습니다. 위치가 없으면 경로를 그릴 수 없습니다.

짧게 적어야 할 때

> 고른 여행 기간의 사진을 모두 찾아 찍은 시간과 위치로 경로를 그리는 앱입니다. 사진 고르기 창은 날짜 범위로 찾을 수 없고 위치를 기본으로 가려 이 기능을 할 수 없습니다.

영문이 필요할 때

> The app's core feature finds every photo taken during a trip the user selects by date and draws the route on a map from each photo's time and location. The photo picker cannot return photos by date range, so users would have to pick hundreds of photos by hand, and any missed photo makes the route wrong. The picker also redacts location by default, and the route cannot be drawn without it.

심사하는 사람에게 함께 알릴 것

- 동영상과 소리 권한은 요청하지 않는다. 기기 위치 권한도 요청하지 않는다
- 권한을 묻기 전에 왜 필요한지 설명하는 화면이 먼저 나온다
- "선택한 사진만 허용"을 골라도 고른 사진으로 지도를 만들 수 있고, 나중에 더 고를 수 있다
- 사진은 로그인하고 저장한 여행만 서버로 보낸다

콘솔이 시연 영상을 요구하면 이 순서로 찍는다: 첫 화면, 날짜 고르기, 권한 설명, 모두 허용, 지도.

## 3. 데이터 보안 양식

| 받는 것 | 구글 분류 | 왜 |
| --- | --- | --- |
| 카카오 회원번호 | 개인 정보, 사용자 ID | 계정 관리 |
| 카카오 닉네임 | 개인 정보, 이름 | 계정 관리 |
| 줄인 사진 | 사진 및 동영상, 사진 | 앱 기능 |
| 사진을 찍은 자리 | 위치, 정확한 위치 | 앱 기능 |
| 여행 제목, 장소 이름, 메모 | 앱 활동, 기타 사용자 제작 콘텐츠 | 앱 기능 |
| 여행 생성, 링크 공유 기록 | 앱 활동, 앱 상호작용 | 분석 |

- 사진 속 위치를 위치로 신고해야 하는지는 구글 도움말에 나와 있지 않다. 찍은 자리를 서버에 저장하므로 "정확한 위치"로 신고하는 쪽을 고른다
- 모두 선택 사항이다. 로그인하지 않으면 아무것도 보내지 않는다
- 다른 회사와 공유하느냐: 아니요. 서버와 저장소 회사는 우리 일을 맡아 하는 곳이고, 링크는 사용자가 직접 보낸다
- 전송할 때 암호화하느냐: 예
- 삭제를 요청할 수 있느냐: 예
- 계정 삭제 주소: `https://tripink.vercel.app/privacy#delete`
- 개인정보 처리방침 주소: `https://tripink.vercel.app/privacy`

## 4. 그림

| 그림 | 크기 | 상태 |
| --- | --- | --- |
| 앱 아이콘 | 512 x 512 PNG, 1MB까지 | `docs/store/icon.png` |
| 대표 그림 | 1024 x 500, 투명 없는 PNG 또는 JPEG | `docs/store/feature.png`, 영어는 `feature-en.png` |
| 폰 화면 | 2장에서 8장, 1080 x 1920이면 추천에 유리 | 실제 폰에서 찍는다 |

폰 화면은 이 순서가 좋다: 여행 지도, 장소 화면, 지난 여행 찾기, 노선도 포스터, 내 여행 목록. 다른 사람 얼굴이나 집 근처가 나오지 않는 여행으로 찍는다.

## 5. 비공개 테스트

2023년 11월 13일 뒤에 만든 개인 계정은 테스터 12명 이상이 14일 연속 참여해야 정식 출시를 신청할 수 있다. 중간에 나갔다 다시 들어오면 날짜를 처음부터 센다. 그래서 15명 넘게 모으는 편이 안전하다.

신청할 때 이런 걸 묻는다. 테스트하는 동안 적어 둔다.

- 테스터를 어떻게 모았고, 기능을 다 써 보았는지
- 어떤 의견을 어떻게 받았고, 무엇을 고쳤는지
- 누가 쓰는 앱이고, 첫해에 몇 명쯤 설치할 것 같은지

테스터에게 보낼 글

> 여행 사진으로 노선도를 그려 주는 안드로이드 앱을 만들고 있는데, 테스터가 필요해요. 아래 링크에서 "테스터 되기"를 누르고 설치한 뒤 2주만 지우지 말아 주세요. 다녀온 여행 하나 만들어 보고 이상한 점이 있으면 알려 주세요.
