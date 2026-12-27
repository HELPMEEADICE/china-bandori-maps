const test = require('node:test');
const assert = require('node:assert/strict');
const { create, createDistrictMatcher } = require('../city-matcher.js');
const { cities, provinces, districts: directory } = require('../map-data.js');
const locations = require('../locations.js');
const allDistricts = Object.entries(directory).flatMap(([parentId, names]) =>
  Object.entries(names).map(([id, name]) => ({ parentId, id, name })));
const resolve = createDistrictMatcher(allDistricts);

const districts = [
  ['cq', '500118', '永川区'], ['cq', '500112', '渝北区'], ['cq', '500233', '忠县'],
  ['bj', '110105', '朝阳区'], ['sh', '310112', '闵行区'], ['sh', '310115', '浦东新区'],
  ['tj', '120104', '南开区'], ['tj', '120105', '河北区'],
  ['440100', '440113', '番禺区'], ['440100', '440115', '南沙区'],
  ['320100', '320106', '鼓楼区'], ['320300', '320302', '鼓楼区'],
  ['211300', '211321', '朝阳县']
].map(([parentId, id, name]) => ({ parentId, id, name }));
const match = createDistrictMatcher(districts);

test('只在所属市匹配区县，同名区分别定位到正确的父级', () => {
  for (const district of districts) {
    assert.equal(match({ name: district.name }, district.parentId), district);
    assert.equal(match({ district_adcode: district.id }, district.parentId), district);
  }
  assert.equal(match({ name: '鼓楼区' }, '440100'), null);
  assert.equal(match({ name: '永川区' }, 'unknown'), null);
  assert.equal(match({ adcode: 320106, name: '鼓楼区' }, '320300'), null);
  assert.equal(match({ name: '朝阳市邦群' }, '211300'), null);
});

test('从群名、原始文字和显式地名识别直辖市及其他城市的区县', () => {
  assert.equal(match({ name: '重庆永川二偶同好会' }, 'cq').name, '永川区');
  assert.equal(match({ raw_text: '重庆市 渝 北 邦群' }, 'cq').name, '渝北区');
  assert.equal(match({ name: '北京朝阳高中邦邦联盟' }, 'bj').name, '朝阳区');
  assert.equal(match({ name: '上海闵行邦群' }, 'sh').name, '闵行区');
  assert.equal(match({ district_name: '浦东' }, 'sh').name, '浦东新区');
  assert.equal(match({ city_name: '广州番禺区' }, '440100').name, '番禺区');
  assert.equal(match({ city: '广州市', name: '南沙邦群' }, '440100').name, '南沙区');
});

test('区县代码和结构化字段优先于群名，多个相互冲突的区县不分配', () => {
  const row = { city_adcode: 440100, name: '番禺区' };
  assert.equal(match({ ...row, adcode: 440115 }, '440100').name, '南沙区');
  assert.equal(match({ ...row, district: '南沙区' }, '440100').name, '南沙区');
  assert.equal(match({ ...row, district_code: '440115', district: '番禺区' }, '440100'), null);
  assert.equal(match({ ...row, district_adcode: '123' }, '440100'), null);
  assert.equal(match({ ...row, district: '未知区' }, '440100'), null);
  assert.equal(match({ ...row, raw_text: '南沙区' }, '440100'), null);
  assert.equal(match({ name: '番禺区南沙区' }, '440100'), null);
  assert.equal(match({ city_adcode: '500000', adcode: '500233' }, 'cq').name, '忠县');
});

test('全市群和省会星标群归市政府驻地，区县和校址优先，非地区群除外', () => {
  const region = (name, parentId) => resolve({ name, type: 'region' }, parentId)?.name;
  assert.equal(region('★①', '440100'), '越秀区');
  assert.equal(resolve({ name: '★', type: 'region', raw_text: '广州市番禺区' }, '440100').name, '番禺区');
  assert.equal(region('上海市①群', 'sh'), '黄浦区');
  assert.equal(region('北京市①群', 'bj'), '通州区');
  assert.equal(region('天津1群', 'tj'), '河西区');
  assert.equal(region('重庆邦o', 'cq'), '渝中区');
  assert.equal(region('重庆永川二偶同好会', 'cq'), '永川区');
  assert.equal(region('番禺区南沙区', '440100'), undefined);
  assert.equal(resolve({ name: '南开大学', type: 'school' }, 'tj').name, '南开区');
  assert.equal(resolve({ name: '河北工业大学', type: 'school' }, 'tj').name, '北辰区');
  assert.equal(match({ name: '永川区', type: 'non-regional' }, 'cq'), null);
});

test('明确校区优先，跨校区及未识别学校不套用默认驻地', () => {
  const school = (name, parentId, extra) => resolve({ name, type: 'school', ...extra }, parentId)?.name;
  assert.equal(school('四川大学', '510100'), '武侯区');
  assert.equal(school('四川大学江安校区', '510100'), '双流区');
  assert.equal(school('四川大学', '510100', { campus: '江安' }), '双流区');
  assert.equal(school('北京大学新燕园校区', 'bj'), '昌平区');
  assert.equal(school('川大同好会', '510100', { district: '武侯区' }), '武侯区');
  assert.equal(school('南京大学鼓楼校区', '320100', { district: '栖霞区' }), '栖霞区');
  assert.equal(school('南京大学苏州校区', '320100'), undefined);
  assert.equal(school('四川大学望江校区与江安校区', '510100'), undefined);
  assert.equal(school('成都大学与电子科技大学', '510100'), undefined);
  assert.equal(school('北京高校联合会', 'bj'), undefined);
  assert.equal(school('重庆邮电大学', 'cq'), '南岸区');
});

test('驻地、学校和各校区全部对应真实下级区县', () => {
  const parents = new Map([...cities, ...provinces].map(c => [c.id, c]));
  assert.deepEqual(Object.keys(directory).sort(), Object.keys(locations.seats).sort());
  for (const [id, seat] of Object.entries(locations.seats)) {
    const name = parents.get(id).name;
    assert.equal(resolve({ name, type: 'region' }, id)?.name, seat, name);
  }
  const matchCity = create(cities);
  for (const [id, schools] of Object.entries(locations.schools)) {
    const parent = parents.get(id);
    for (const { name, district, campuses } of schools) {
      const row = { name, type: 'school' };
      if (parent.province) assert.equal(matchCity(row, parent.province)?.id, id, name);
      assert.equal(resolve(row, id)?.name, district, name);
      for (const [campus, target] of Object.entries(campuses || {})) {
        assert.equal(resolve({ ...row, campus }, id)?.name, target, name + campus);
      }
    }
  }
});

test('区县字段能定位到省内唯一的上级城市，不猜测跨市重名区', () => {
  const matchCity = create(cities);
  assert.equal(matchCity({ district: '番禺区' }, '广东').name, '广州市');
  assert.equal(matchCity({ district_adcode: 440115 }, '广东').name, '广州市');
  assert.equal(matchCity({ district_name: '鼓楼区' }, '江苏'), null);
  assert.equal(matchCity({ city: '南京市', district_name: '鼓楼区' }, '江苏').name, '南京市');
});
