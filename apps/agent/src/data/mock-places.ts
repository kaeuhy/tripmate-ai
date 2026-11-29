export type PlaceCategory = 'food' | 'hotel' | 'attraction' | 'cafe';

export type Place = {
  id: string;
  city: string;
  name: string;
  category: PlaceCategory;
  area: string;
  estimatedCostKrw: number;
  summary: string;
};

// Phase 1 테스트용 Mock 장소 카탈로그 (추후 외부 장소 API 또는 NestJS DB로 교체 가능)
export const MOCK_PLACES: readonly Place[] = [
  {
    id: 'osa-food-1',
    city: '오사카',
    name: '이치란 라멘 도톤보리점',
    category: 'food',
    area: '난바/도톤보리',
    estimatedCostKrw: 15_000,
    summary: '진한 돈코츠 육수의 대표 라멘집, 1인 부스 좌석',
  },
  {
    id: 'osa-food-2',
    city: '오사카',
    name: '미즈노 오코노미야키',
    category: 'food',
    area: '난바/도톤보리',
    estimatedCostKrw: 22_000,
    summary: '미쉐린 빕 구르망 선정, 산마가 들어간 야마이모야키가 시그니처',
  },
  {
    id: 'osa-food-3',
    city: '오사카',
    name: '쿠로몬 시장 해산물 투어',
    category: 'food',
    area: '닛폰바시',
    estimatedCostKrw: 35_000,
    summary: '참치·성게·가리비 구이를 즉석에서 맛보는 전통 먹거리 시장',
  },
  {
    id: 'osa-food-4',
    city: '오사카',
    name: '마츠사카규 야키니쿠 M',
    category: 'food',
    area: '난바/호젠지',
    estimatedCostKrw: 95_000,
    summary: '고급 마츠사카 와규 화로구이 코스 (예산 주의 구간)',
  },
  {
    id: 'osa-cafe-1',
    city: '오사카',
    name: '리조트 블루보틀 우메다',
    category: 'cafe',
    area: '우메다',
    estimatedCostKrw: 12_000,
    summary: '우메다 쇼핑 후 들르기 좋은 깔끔한 스페셜티 커피',
  },
  {
    id: 'osa-hotel-1',
    city: '오사카',
    name: '크로스 호텔 오사카',
    category: 'hotel',
    area: '난바/도톤보리',
    estimatedCostKrw: 220_000,
    summary: '도톤보리 도보 2분, 1박 기준 가성비 좋은 중심가 호텔',
  },
  {
    id: 'osa-hotel-2',
    city: '오사카',
    name: '콘래드 오사카',
    category: 'hotel',
    area: '나카노시마',
    estimatedCostKrw: 650_000,
    summary: '오사카 시내 파노라마 뷰 5성급 럭셔리 호텔 (1박 기준)',
  },
  {
    id: 'osa-attr-1',
    city: '오사카',
    name: '오사카성 천수각',
    category: 'attraction',
    area: '오사카성 공원',
    estimatedCostKrw: 12_000,
    summary: '오사카 대표 역사 랜드마크, 산책 코스로 추천',
  },
  {
    id: 'osa-attr-2',
    city: '오사카',
    name: '우메다 스카이 빌딩 공중정원',
    category: 'attraction',
    area: '우메다',
    estimatedCostKrw: 20_000,
    summary: '해 질 녘 360도 오사카 야경 명소',
  },
  {
    id: 'osa-attr-3',
    city: '오사카',
    name: '유니버설 스튜디오 재팬 (USJ)',
    category: 'attraction',
    area: '베이 에어리어',
    estimatedCostKrw: 130_000,
    summary: '슈퍼 닌텐도 월드·해리포터 테마파크 (1일 입장권 기준)',
  },
  {
    id: 'tyo-food-1',
    city: '도쿄',
    name: '츠키지 장외시장 스시',
    category: 'food',
    area: '츠키지',
    estimatedCostKrw: 40_000,
    summary: '아침부터 신선한 해산물 덮밥과 초밥을 즐기는 시장',
  },
  {
    id: 'tyo-attr-1',
    city: '도쿄',
    name: '시부야 스카이 전망대',
    category: 'attraction',
    area: '시부야',
    estimatedCostKrw: 28_000,
    summary: '시부야 스크램블 교차로를 내려다보는 루프탑 전망대',
  },
];
