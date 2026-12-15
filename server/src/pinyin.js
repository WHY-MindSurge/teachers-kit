'use strict';
/**
 * 拼音工具（占位实现）
 * 目前返回空串，页面搜索按姓名/学号匹配即可。
 * 需要拼音首字母搜索时，把 hanzi→拼音 的字典放进同一目录，在这里查表返回即可，例如：
 *   const dict = require('./pinyin-dict.json'); return [...name].map(c => dict[c] || c).join('');
 */
module.exports = function pinyin(name) {
  return '';
};
