const test = require('node:test');
const assert = require('node:assert/strict');
const { create, shortName } = require('../city-matcher.js');
const { provinces, cities } = require('../map-data.js');

const match = create(cities);

test('省市路径、标注和行政区关联完整', () => {
  const names = new Set(provinces.map(p => p.name));
  assert.equal(names.size, 34);
  assert.equal(new Set(cities.map(c => c.id)).size, cities.length);
  assert.equal(new Set(cities.map(c => c.province)).size, 27);
  for (const region of [...provinces, ...cities]) {
    assert.match(region.d, /^M[\d., MZ]+Z$/);
    assert.ok(region.x > 0 && region.x < 960 && region.y > 0 && region.y < 700);
  }
  for (const city of cities) {
    assert.match(city.id, /^\d{6}$/);
    assert.ok(names.has(city.province), city.name);
  }
});

test('所有市级单元可按全名、省市连写、行政代码及收录的区县名查回', () => {
  for (const city of cities) {
    const { name, province, id } = city;
    assert.equal(match({ name }, province), city, name);
    assert.equal(match({ name: province + name }, province), city, province + name);
    assert.equal(match({ adcode: id }, province), city, id);
    assert.equal(match({ city: shortName(name) }, province), city, name);
    for (const district of city.districts || []) {
      assert.equal(match({ name: district + '邦群' }, province), city, district);
    }
  }
});

test('省内识别群名、原始文字、区县及自治州简称', () => {
  assert.equal(match({ name: '广州市增城区' }, '广东').name, '广州市');
  assert.equal(match({ name: '广州邦o' }, '广东').name, '广州市');
  assert.equal(match({ name: '番禺区南沙区' }, '广东').name, '广州市');
  assert.equal(match({ name: '南山区同好会' }, '广东').name, '深圳市');
  assert.equal(match({ name: '宜兴市' }, '江苏').name, '无锡市');
  assert.equal(match({ name: '昆山邦群' }, '江苏').name, '苏州市');
  assert.equal(match({ name: '鼓楼区' }, '江苏'), null);
  assert.equal(match({ name: '南京市鼓楼区' }, '江苏').name, '南京市');
  assert.equal(match({ raw_text: '江苏省徐州市邳州市' }, '江苏').name, '徐州市');
  assert.equal(match({ name: '红河拉邦结派同好会' }, '云南').name, '红河哈尼族彝族自治州');
  assert.equal(match({ name: '吉林省邦群' }, '吉林'), null);
  assert.equal(match({ name: '吉林市邦群' }, '吉林').name, '吉林市');
  assert.equal(match({ name: '陕西安康' }, '陕西').name, '安康市');
  assert.equal(match({ name: '峨眉山市' }, '四川').name, '乐山市');
  assert.equal(match({ name: '眉山市' }, '四川').name, '眉山市');
  assert.equal(shortName('黔西南布依族苗族自治州'), '黔西南');
  assert.equal(shortName('锡林郭勒盟'), '锡林郭勒');
  assert.equal(shortName('大兴安岭地区'), '大兴安岭');
});

test('显式城市或区县行政代码优先于群名，拒绝跨省和冲突字段', () => {
  assert.equal(match({ city: '深圳', name: '广州' }, '广东').name, '深圳市');
  assert.equal(match({ adcode: 440113, name: '深圳' }, '广东').name, '广州市');
  assert.equal(match({ adcode: '440100', city: '广州' }, '广东').name, '广州市');
  assert.equal(match({ city: '深圳', adcode: '440100' }, '广东'), null);
  assert.equal(match({ adcode: 440100, name: '杭州' }, '浙江'), null);
  assert.equal(match({ city: '杭州', name: '广州' }, '广东'), null);
});

test('校名与地名同名时按学校所在地匹配，跨市校群保留在省级', () => {
  const school = (name, province) => match({ type: 'school', name }, province);
  assert.equal(school('吉林大学-JLU BanG Dream', '吉林').name, '长春市');
  assert.equal(school('中山大学', '广东').name, '广州市');
  assert.equal(school('HZAU邦多利同好会', '湖北').name, '武汉市');
  assert.equal(school('东南大学', '江苏').name, '南京市');
  assert.equal(school('大连民族大学', '山东'), null);
  assert.equal(school('西安医学院&陕西中医药大学', '陕西'), null);
});

test('无依据或多市歧义时不分配，忽略海外和非地区群', () => {
  assert.equal(match({}, '广东'), null);
  assert.equal(match({ name: '潮汕地区' }, '广东'), null);
  assert.equal(match({ name: '广州深圳双城群' }, '广东'), null);
  assert.equal(match({ name: '广州', raw_text: '深圳' }, '广东'), null);
  assert.equal(match({ name: '广州' }, '海外'), null);
  assert.equal(match({ name: '广州', type: 'non-regional' }, '广东'), null);
});

test('纯 ★ 地区群归入 27 个省会或首府，直辖市和港澳台维持原范围', () => {
  const star = { type: 'region', name: '★' };
  const capitals = cities.filter(city => city.id.endsWith('0100'));
  assert.equal(capitals.length, 27);
  for (const capital of capitals) {
    assert.equal(match(star, capital.province), capital, capital.province);
  }
  for (const province of ['北京', '上海', '天津', '重庆', '香港', '澳门', '台湾', '海外']) {
    assert.equal(match(star, province), null);
  }
  assert.equal(match({ ...star, name: ' ★① ', raw_text: '★① 123456' }, '四川').name, '成都市');
  assert.equal(match({ ...star, name: '★②' }, '四川').name, '成都市');
});

test('★ 不覆盖已有城市，不将装饰星、校群或非地区群归入省会', () => {
  const star = { type: 'region', name: '★' };
  assert.equal(match({ ...star, city: '深圳' }, '广东').name, '深圳市');
  assert.equal(match({ ...star, adcode: '440300' }, '广东').name, '深圳市');
  assert.equal(match({ ...star, raw_text: '深圳 ★' }, '广东').name, '深圳市');
  assert.equal(match({ ...star, city: '杭州' }, '广东'), null);
  assert.equal(match({ ...star, raw_text: '深圳、珠海' }, '广东'), null);
  assert.equal(match({ ...star, name: '★同好会★' }, '广东'), null);
  assert.equal(match({ ...star, name: '省内联合群', raw_text: '★' }, '广东'), null);
  assert.equal(match({ ...star, type: 'school', name: '★岭南师范学院★' }, '广东').name, '湛江市');
  for (const type of ['school', 'non-regional', 'other']) {
    assert.equal(match({ ...star, type }, '广东'), null);
  }
});
