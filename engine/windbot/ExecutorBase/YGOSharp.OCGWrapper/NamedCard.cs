using System.Data;

namespace YGOSharp.OCGWrapper
{
    public class NamedCard : Card
    {
        public string Name { get; private set; }
        public string Description { get; private set; }
        /// <summary>texts.str16: only the Journey run database uses it (see JourneyInfo).</summary>
        public string Tag { get; private set; }

        internal NamedCard(IDataRecord reader) : base(reader)
        {
            Name = reader.GetString(10);
            Description = reader.GetString(11);
            if (Id >= 1900000000 && reader.FieldCount > 13 && !reader.IsDBNull(13))
                Tag = reader.GetString(13);
        }

        public static new NamedCard Get(long id)
        {
            return NamedCardsManager.GetCard(id);
        }
    }
}
