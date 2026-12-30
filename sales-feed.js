// Browser and build use the same decoder. The source file and GitHub writer
// keep their existing schema. Nonstandard rows travel as full objects.
function decodeSalesFeed(feed) {
  if (feed?.version !== 1 || !feed.shared || !Number.isSafeInteger(feed.count) || feed.count < 0)
    throw Error('공용 조회 자료의 형식이 올바르지 않습니다.');
  if (Array.isArray(feed.shared.uploads)) {
    if (feed.shared.uploads.length !== feed.count) throw Error('공용 매출 건수 불일치');
    return feed.shared;
  }
  const {dates, vendors, pairs, datesAt, vendorsAt, productsAt, amounts} = feed;
  const n = feed.count;
  if (![datesAt, vendorsAt, productsAt, amounts].every(col=>Array.isArray(col)&&col.length===n))
    throw Error('공용 매출 열 길이 불일치');
  const uploads = new Array(n);
  for (let i=0;i<n;i++) {
    const pair = pairs[productsAt[i]], d = dates[datesAt[i]], v = vendors[vendorsAt[i]];
    if (!pair || pair.length!==2 || d===undefined || v===undefined) throw Error('거래 정보 누락');
    uploads[i] = {d,v,g:pair[0],m:pair[1],a:amounts[i]};
  }
  return {...feed.shared,uploads};
}
if (typeof module !== 'undefined' && module.exports) module.exports=decodeSalesFeed;
if (typeof window !== 'undefined') window.sfDecodeSalesFeed=decodeSalesFeed;
