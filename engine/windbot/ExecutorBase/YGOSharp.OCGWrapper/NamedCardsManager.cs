using System.Collections.Generic;
using System.Data;
#if !NET
using Mono.Data.Sqlite;
#else
using Microsoft.Data.Sqlite;
#endif
using System;
using System.IO;
using System.Linq;
using System.Collections.Concurrent;

namespace YGOSharp.OCGWrapper
{
    public static class NamedCardsManager
    {
        private static IDictionary<long, NamedCard> _cards = new Dictionary<long, NamedCard>();

        public static void SetThreadSafe()
        {
            _cards = new ConcurrentDictionary<long, NamedCard>();
        }

        public static void LoadDatabase(string databaseFullPath)
        {
            try
            {
                if (!File.Exists(databaseFullPath))
                {
                    throw new Exception("Could not find the cards database.");
                }

                using (SqliteConnection connection = new SqliteConnection("Data Source=" + databaseFullPath))
                {
                    connection.Open();

                    // The Goat Pro databases also carry the EDOPro "category" column; plain
                    // YGOPro ones do not, so fall back to the old query.
                    const string baseColumns = "SELECT datas.id, ot, alias, setcode, type, level, race, attribute, atk, def, texts.name, texts.desc";
                    const string tables = " FROM datas INNER JOIN texts ON datas.id = texts.id";
                    IDbCommand command;
                    IDataReader reader;
                    try
                    {
                        command = new SqliteCommand(baseColumns + ", datas.category, texts.str16" + tables, connection);
                        reader = command.ExecuteReader();
                    }
                    catch (Exception)
                    {
                        command = new SqliteCommand(baseColumns + tables, connection);
                        reader = command.ExecuteReader();
                    }
                    using (command)
                    using (reader)
                    {
                        while (reader.Read())
                        {
                            LoadCard(reader);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                throw new Exception("Could not initialize the cards database. Check the inner exception for more details.", ex);
            }
        }

        internal static NamedCard GetCard(long id)
        {
            if (_cards.ContainsKey(id))
                return _cards[id];
            return null;
        }

        public static IList<NamedCard> GetAllCards()
        {
            return _cards.Values.ToList();
        }

        private static void LoadCard(IDataRecord reader)
        {
            NamedCard card = new NamedCard(reader);
            _cards[card.Id] = card;
        }
    }
}
